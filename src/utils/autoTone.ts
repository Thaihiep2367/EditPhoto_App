import { Adjustments } from '../types/editor';

export interface HistogramData {
  r: number[]; // 64 bins chuẩn hóa 0..1
  g: number[];
  b: number[];
  luma: number[];
}

export interface AutoToneResult {
  patch: Partial<Adjustments>;
  summary: string;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, Math.round(v)));
}

/**
 * Tính biểu đồ Histogram 64 cột (R, G, B, Luma) từ ảnh nguồn (thu nhỏ ~180px để chạy < 3ms)
 */
export function computeHistogramFromRgba(rgba: Uint8ClampedArray): HistogramData {
  const BINS = 64;
  const r = new Array<number>(BINS).fill(0);
  const g = new Array<number>(BINS).fill(0);
  const b = new Array<number>(BINS).fill(0);
  const luma = new Array<number>(BINS).fill(0);

  for (let i = 0; i < rgba.length; i += 4) {
    if (rgba[i + 3] < 20) continue;
    const rv = rgba[i];
    const gv = rgba[i + 1];
    const bv = rgba[i + 2];
    const lv = Math.round(0.299 * rv + 0.587 * gv + 0.114 * bv);

    r[rv >> 2]++;
    g[gv >> 2]++;
    b[bv >> 2]++;
    luma[lv >> 2]++;
  }

  let maxVal = 1;
  for (let i = 0; i < BINS; i++) {
    if (r[i] > maxVal) maxVal = r[i];
    if (g[i] > maxVal) maxVal = g[i];
    if (b[i] > maxVal) maxVal = b[i];
    if (luma[i] > maxVal) maxVal = luma[i];
  }

  return {
    r: r.map((v) => v / maxVal),
    g: g.map((v) => v / maxVal),
    b: b.map((v) => v / maxVal),
    luma: luma.map((v) => v / maxVal),
  };
}

/**
 * Tính Auto Tone & Auto White Balance thật dựa trên phân vị 2%–98% và thuật toán Gray-World
 */
export function computeAutoToneFromRgba(rgba: Uint8ClampedArray): AutoToneResult {
  const lumaHist = new Uint32Array(256);
  let sumR = 0, sumG = 0, sumB = 0, sumLuma = 0;
  let count = 0;

  for (let i = 0; i < rgba.length; i += 4) {
    if (rgba[i + 3] < 20) continue;
    const rv = rgba[i];
    const gv = rgba[i + 1];
    const bv = rgba[i + 2];
    const lv = Math.round(0.299 * rv + 0.587 * gv + 0.114 * bv);
    lumaHist[lv]++;
    sumR += rv;
    sumG += gv;
    sumB += bv;
    sumLuma += lv;
    count++;
  }

  if (count === 0) {
    return { patch: {}, summary: 'Ảnh trống, không thể cân bằng tự động.' };
  }

  const avgR = sumR / count;
  const avgG = sumG / count;
  const avgB = sumB / count;
  const avgLuma = sumLuma / count;

  // Tìm phân vị 2% (điểm tối) và 98% (điểm sáng)
  const lowTarget = count * 0.02;
  const highTarget = count * 0.98;
  let acc = 0;
  let p2 = 0;
  let p98 = 255;
  for (let i = 0; i < 256; i++) {
    acc += lumaHist[i];
    if (acc >= lowTarget) {
      p2 = i;
      break;
    }
  }
  acc = 0;
  for (let i = 0; i < 256; i++) {
    acc += lumaHist[i];
    if (acc >= highTarget) {
      p98 = i;
      break;
    }
  }

  // 1. Cân bằng Phơi sáng (đưa độ sáng trung bình hướng nhẹ về ~126)
  const exposure = clamp((126 - avgLuma) * 0.42, -32, 36);

  // 2. Cân bằng tương phản theo dải động thực tế (p98 - p2)
  const dynamicRange = p98 - p2;
  const contrast = dynamicRange < 170 ? clamp((195 - dynamicRange) * 0.25, 4, 28) : clamp((220 - dynamicRange) * 0.1, -10, 12);

  // 3. Kéo Highlights nếu bị cháy sáng (p98 > 242) và kéo Shadows nếu vùng tối bệt (p2 < 18)
  const highlights = p98 > 240 ? clamp(-(p98 - 220) * 1.1, -40, 0) : 0;
  const shadows = p2 < 22 ? clamp((28 - p2) * 1.2, 0, 34) : 0;
  const blacks = p2 > 30 ? clamp(-(p2 - 20) * 0.6, -24, 0) : 0;
  const whites = p98 < 225 ? clamp((235 - p98) * 0.5, 0, 22) : 0;

  // 4. Auto White Balance (Gray-World nhẹ 35% để khử ám màu mà không làm mất không khí ảnh)
  const rbDiff = avgB - avgR; // dương = ảnh đang ám xanh lạnh -> tăng ấm (+)
  const temperature = clamp(rbDiff * 0.45, -24, 24);
  const gDiff = avgG - (avgR + avgB) * 0.5; // dương = ám xanh lá -> tăng hồng (+)
  const tint = clamp(gDiff * 0.45, -18, 18);

  return {
    patch: {
      exposure,
      contrast,
      highlights,
      shadows,
      whites,
      blacks,
      temperature,
      tint,
      clarity: 8,
    },
    summary: `Auto cân bằng: Phơi sáng ${exposure >= 0 ? '+' : ''}${exposure}, Tương phản ${contrast >= 0 ? '+' : ''}${contrast}, Cân bằng trắng ${temperature >= 0 ? '+' : ''}${temperature}.`,
  };
}

export async function analyzeImagePixels(imageSrc: string): Promise<Uint8ClampedArray | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const maxEdge = 180;
      const scale = Math.min(1, maxEdge / Math.max(1, img.naturalWidth, img.naturalHeight));
      const w = Math.max(16, Math.round(img.naturalWidth * scale));
      const h = Math.max(16, Math.round(img.naturalHeight * scale));
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const ctx = c.getContext('2d');
      if (!ctx) {
        resolve(null);
        return;
      }
      ctx.drawImage(img, 0, 0, w, h);
      resolve(ctx.getImageData(0, 0, w, h).data);
    };
    img.onerror = () => resolve(null);
    img.src = imageSrc;
  });
}
