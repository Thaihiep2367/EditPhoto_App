export interface ParsedLut3D {
  title: string;
  size: number; // thường là 17 hoặc 33
  width: number; // size * size
  height: number; // size
  rgba: Uint8Array; // width * height * 4
}

/**
 * Phân tích file .cube (Adobe 3D LUT) chuẩn thành mảng RGBA 2D strip:
 * - Chiều rộng = size * size (mỗi lát B nằm cạnh nhau theo trục X, R tăng theo X trong lát)
 * - Chiều cao = size (G tăng theo Y từ 0..size-1)
 */
export function parseCubeLut(cubeText: string, fallbackName = 'Custom LUT'): ParsedLut3D {
  const lines = cubeText.split(/\r?\n/);
  let title = fallbackName.replace(/\.cube$/i, '').replace(/[_-]+/g, ' ').trim();
  let size = 0;
  let domainMin = [0, 0, 0];
  let domainMax = [1, 1, 1];
  const values: number[] = [];

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;

    if (line.startsWith('TITLE')) {
      const m = line.match(/TITLE\s+"([^"]+)"/i);
      if (m && m[1].trim()) title = m[1].trim();
      continue;
    }
    if (line.startsWith('LUT_3D_SIZE')) {
      const parts = line.split(/\s+/);
      const n = parseInt(parts[1], 10);
      if (Number.isFinite(n) && n >= 2 && n <= 65) size = n;
      continue;
    }
    if (line.startsWith('DOMAIN_MIN')) {
      const parts = line.split(/\s+/).slice(1).map(Number);
      if (parts.length === 3 && parts.every(Number.isFinite)) domainMin = parts;
      continue;
    }
    if (line.startsWith('DOMAIN_MAX')) {
      const parts = line.split(/\s+/).slice(1).map(Number);
      if (parts.length === 3 && parts.every(Number.isFinite)) domainMax = parts;
      continue;
    }

    const parts = line.split(/\s+/);
    if (parts.length >= 3) {
      const r = parseFloat(parts[0]);
      const g = parseFloat(parts[1]);
      const b = parseFloat(parts[2]);
      if (Number.isFinite(r) && Number.isFinite(g) && Number.isFinite(b)) {
        values.push(r, g, b);
      }
    }
  }

  if (size === 0) {
    // Suy luận size từ tổng số điểm (N^3)
    const count = Math.round(values.length / 3);
    const inferred = Math.round(Math.cbrt(count));
    if (inferred * inferred * inferred === count && inferred >= 2) {
      size = inferred;
    } else {
      throw new Error('File .cube không hợp lệ (thiếu LUT_3D_SIZE).');
    }
  }

  const expected = size * size * size * 3;
  if (values.length < expected) {
    throw new Error(`File .cube thiếu dữ liệu màu (${values.length / 3}/${size * size * size}).`);
  }

  const width = size * size;
  const height = size;
  const rgba = new Uint8Array(width * height * 4);

  const rangeR = domainMax[0] - domainMin[0] || 1;
  const rangeG = domainMax[1] - domainMin[1] || 1;
  const rangeB = domainMax[2] - domainMin[2] || 1;

  // Chuẩn Adobe .cube: R thay đổi nhanh nhất, đến G, rồi đến B
  let idx = 0;
  for (let b = 0; b < size; b++) {
    for (let g = 0; g < size; g++) {
      for (let r = 0; r < size; r++) {
        const vr = Math.max(0, Math.min(1, (values[idx] - domainMin[0]) / rangeR));
        const vg = Math.max(0, Math.min(1, (values[idx + 1] - domainMin[1]) / rangeG));
        const vb = Math.max(0, Math.min(1, (values[idx + 2] - domainMin[2]) / rangeB));
        idx += 3;

        const px = b * size + r;
        const py = g;
        const outOffset = (py * width + px) * 4;
        rgba[outOffset] = Math.round(vr * 255);
        rgba[outOffset + 1] = Math.round(vg * 255);
        rgba[outOffset + 2] = Math.round(vb * 255);
        rgba[outOffset + 3] = 255;
      }
    }
  }

  return { title, size, width, height, rgba };
}

/**
 * Chuyển ParsedLut3D thành PNG DataURL siêu nhẹ để lưu vào IndexedDB & nạp vào WebGL
 */
export function lut3dToDataUrl(lut: ParsedLut3D): string {
  const canvas = document.createElement('canvas');
  canvas.width = lut.width;
  canvas.height = lut.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  const imgData = ctx.createImageData(lut.width, lut.height);
  imgData.data.set(lut.rgba);
  ctx.putImageData(imgData, 0, 0);
  return canvas.toDataURL('image/png');
}

// Cache HTMLImageElement cho các 3D LUT PNG đang dùng
const lutImageCache = new Map<string, HTMLImageElement>();

export function getCachedLutImage(url: string): HTMLImageElement | null {
  const img = lutImageCache.get(url);
  if (img && img.complete && img.naturalWidth > 0) return img;
  return null;
}

export function preloadLutImage(url: string): Promise<HTMLImageElement> {
  const existing = getCachedLutImage(url);
  if (existing) return Promise.resolve(existing);

  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      lutImageCache.set(url, img);
      resolve(img);
    };
    img.onerror = reject;
    img.src = url;
  });
}
