import { Point } from '../types/editor';

export interface AiProgress {
  percent: number;
  message: string;
}

export interface InpaintStroke {
  id: string;
  points: Point[];
  size: number; // px ở chuẩn 1000px
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

function loadHtmlImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

/**
 * 1. Tách nền 1 chạm bằng ONNX/WASM chạy cục bộ trên trình duyệt
 */
export async function runBackgroundRemoval(
  imageSrc: string,
  onProgress?: (p: AiProgress) => void
): Promise<string> {
  onProgress?.({ percent: 8, message: 'Đang khởi động mô hình tách nền AI...' });

  const { removeBackground } = await import('@imgly/background-removal');

  const blob = await removeBackground(imageSrc, {
    progress: (key: string, current: number, total: number) => {
      if (!total || total <= 0) return;
      const ratio = Math.min(1, Math.max(0, current / total));
      const isFetch = key.includes('fetch');
      const percent = isFetch
        ? Math.round(10 + ratio * 55)
        : Math.round(65 + ratio * 30);
      const message = isFetch
        ? `Đang tải mô hình AI (${Math.round(ratio * 100)}%) — Chỉ tải 1 lần đầu...`
        : `Đang tách chủ thể khỏi phông nền (${Math.round(ratio * 100)}%)...`;
      onProgress?.({ percent, message });
    },
  });

  onProgress?.({ percent: 98, message: 'Đang hoàn tất ảnh nền trong suốt...' });
  const dataUrl = await blobToDataUrl(blob);
  onProgress?.({ percent: 100, message: 'Hoàn tất tách nền!' });
  return dataUrl;
}

/**
 * Vẽ các nét tô của người dùng thành mask nhị phân (1 = cần xóa, 0 = giữ nguyên)
 */
function buildBinaryMask(
  strokes: InpaintStroke[],
  width: number,
  height: number
): Uint8Array {
  const maskCanvas = document.createElement('canvas');
  maskCanvas.width = width;
  maskCanvas.height = height;
  const ctx = maskCanvas.getContext('2d');
  const mask = new Uint8Array(width * height);
  if (!ctx) return mask;

  const scaleFactor = Math.max(width, height) / 1000;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#ffffff';

  for (const s of strokes) {
    if (s.points.length === 0) continue;
    ctx.lineWidth = Math.max(3, s.size * scaleFactor);
    ctx.beginPath();
    ctx.moveTo(s.points[0].x * width, s.points[0].y * height);
    if (s.points.length === 1) {
      ctx.lineTo(s.points[0].x * width + 0.1, s.points[0].y * height + 0.1);
    } else {
      for (let i = 1; i < s.points.length; i++) {
        ctx.lineTo(s.points[i].x * width, s.points[i].y * height);
      }
    }
    ctx.stroke();
  }

  const data = ctx.getImageData(0, 0, width, height).data;
  for (let i = 0; i < width * height; i++) {
    if (data[i * 4 + 3] > 20) {
      mask[i] = 1;
    }
  }
  return mask;
}

/**
 * Lấp vùng mask theo từng mức phân giải (Multi-scale Harmonic Diffusion Inpainting)
 */
function inpaintLevel(
  rgba: Uint8ClampedArray,
  mask: Uint8Array,
  w: number,
  h: number,
  iterations: number
) {
  const known = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) {
    known[i] = mask[i] === 0 ? 1 : 0;
  }

  // Pha 1: Lan truyền nhanh từ biên vào tâm để khởi tạo màu nền hợp lý
  let remaining = 0;
  for (let i = 0; i < w * h; i++) if (known[i] === 0) remaining++;

  let safety = Math.max(w, h);
  while (remaining > 0 && safety-- > 0) {
    const newlyFilled: number[] = [];
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const idx = y * w + x;
        if (known[idx] === 1) continue;

        let r = 0, g = 0, b = 0, a = 0, count = 0;
        for (let dy = -1; dy <= 1; dy++) {
          const ny = y + dy;
          if (ny < 0 || ny >= h) continue;
          for (let dx = -1; dx <= 1; dx++) {
            if (dx === 0 && dy === 0) continue;
            const nx = x + dx;
            if (nx < 0 || nx >= w) continue;
            const nIdx = ny * w + nx;
            if (known[nIdx] === 1) {
              const weight = dx === 0 || dy === 0 ? 1.4 : 1.0;
              r += rgba[nIdx * 4] * weight;
              g += rgba[nIdx * 4 + 1] * weight;
              b += rgba[nIdx * 4 + 2] * weight;
              a += rgba[nIdx * 4 + 3] * weight;
              count += weight;
            }
          }
        }
        if (count > 0) {
          rgba[idx * 4] = r / count;
          rgba[idx * 4 + 1] = g / count;
          rgba[idx * 4 + 2] = b / count;
          rgba[idx * 4 + 3] = a / count;
          newlyFilled.push(idx);
        }
      }
    }
    if (newlyFilled.length === 0) break;
    for (const idx of newlyFilled) {
      known[idx] = 1;
      remaining--;
    }
  }

  // Pha 2: Làm mịn Gauss-Seidel trong vùng mask để hòa vào nền tự nhiên
  const omega = 1.45;
  for (let iter = 0; iter < iterations; iter++) {
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const idx = y * w + x;
        if (mask[idx] === 0) continue;

        const p = idx * 4;
        const pL = (idx - 1) * 4;
        const pR = (idx + 1) * 4;
        const pT = (idx - w) * 4;
        const pB = (idx + w) * 4;

        for (let c = 0; c < 4; c++) {
          const avg = (rgba[pL + c] + rgba[pR + c] + rgba[pT + c] + rgba[pB + c]) * 0.25;
          const next = rgba[p + c] + omega * (avg - rgba[p + c]);
          rgba[p + c] = next < 0 ? 0 : next > 255 ? 255 : next;
        }
      }
    }
  }
}

/**
 * 2. Xóa vật thể thừa theo vùng đã tô (chạy trực tiếp trên trình duyệt)
 */
export async function runObjectInpainting(
  imageSrc: string,
  strokes: InpaintStroke[],
  onProgress?: (p: AiProgress) => void
): Promise<string> {
  onProgress?.({ percent: 15, message: 'Đang phân tích vùng vật thể cần xóa...' });
  const img = await loadHtmlImage(imageSrc);

  const w = img.naturalWidth;
  const h = img.naturalHeight;

  // Giới hạn độ phân giải xử lý nội bộ để đảm bảo tốc độ mượt (< 1s)
  const maxWork = 1280;
  const scale = Math.max(w, h) > maxWork ? maxWork / Math.max(w, h) : 1;
  const workW = Math.max(1, Math.round(w * scale));
  const workH = Math.max(1, Math.round(h * scale));

  const workCanvas = document.createElement('canvas');
  workCanvas.width = workW;
  workCanvas.height = workH;
  const wctx = workCanvas.getContext('2d');
  if (!wctx) return imageSrc;
  wctx.drawImage(img, 0, 0, workW, workH);

  const imgData = wctx.getImageData(0, 0, workW, workH);
  const mask = buildBinaryMask(strokes, workW, workH);

  onProgress?.({ percent: 45, message: 'Đang tái tạo nền và xóa vật thể...' });
  await new Promise((r) => setTimeout(r, 20));

  inpaintLevel(imgData.data, mask, workW, workH, 24);
  wctx.putImageData(imgData, 0, 0);

  onProgress?.({ percent: 85, message: 'Đang ghép vùng đã xử lý về độ phân giải gốc...' });
  await new Promise((r) => setTimeout(r, 15));

  // Nếu ảnh gốc lớn hơn workCanvas, chỉ thay thế đúng vùng đã tô để giữ 100% độ nét phần còn lại
  const outCanvas = document.createElement('canvas');
  outCanvas.width = w;
  outCanvas.height = h;
  const octx = outCanvas.getContext('2d');
  if (!octx) return workCanvas.toDataURL('image/png');

  octx.drawImage(img, 0, 0, w, h);

  // Vẽ vùng đã inpaint qua mặt nạ mềm để biên chuyển tiếp mượt
  const patchCanvas = document.createElement('canvas');
  patchCanvas.width = w;
  patchCanvas.height = h;
  const pctx = patchCanvas.getContext('2d');
  if (pctx) {
    pctx.imageSmoothingQuality = 'high';
    pctx.drawImage(workCanvas, 0, 0, w, h);

    const softMaskCanvas = document.createElement('canvas');
    softMaskCanvas.width = w;
    softMaskCanvas.height = h;
    const smctx = softMaskCanvas.getContext('2d');
    if (smctx) {
      const sf = Math.max(w, h) / 1000;
      smctx.lineCap = 'round';
      smctx.lineJoin = 'round';
      smctx.strokeStyle = '#ffffff';
      smctx.filter = `blur(${Math.max(1.5, 2.5 * sf)}px)`;
      for (const s of strokes) {
        if (s.points.length === 0) continue;
        smctx.lineWidth = Math.max(3, s.size * sf);
        smctx.beginPath();
        smctx.moveTo(s.points[0].x * w, s.points[0].y * h);
        for (let i = 1; i < s.points.length; i++) {
          smctx.lineTo(s.points[i].x * w, s.points[i].y * h);
        }
        smctx.stroke();
      }
      pctx.globalCompositeOperation = 'destination-in';
      pctx.drawImage(softMaskCanvas, 0, 0);
    }
    octx.drawImage(patchCanvas, 0, 0);
  }

  onProgress?.({ percent: 100, message: 'Đã xóa vật thể thành công!' });
  return outCanvas.toDataURL('image/png');
}

/**
 * 3. Làm nét chi tiết (Edge-preserving Unsharp Mask) hoặc Tăng độ phân giải 2x
 */
export async function runEnhanceOrUpscale(
  imageSrc: string,
  mode: 'sharpen' | 'upscale2x',
  strength = 65,
  onProgress?: (p: AiProgress) => void
): Promise<{ dataUrl: string; width: number; height: number }> {
  onProgress?.({
    percent: 20,
    message:
      mode === 'upscale2x'
        ? 'Đang nâng độ phân giải 2x...'
        : 'Đang phân tích chi tiết cạnh để làm nét...',
  });
  await new Promise((r) => setTimeout(r, 20));

  const img = await loadHtmlImage(imageSrc);
  let targetW = img.naturalWidth;
  let targetH = img.naturalHeight;

  if (mode === 'upscale2x') {
    const maxEdge = 3840;
    const scale = Math.min(2, maxEdge / Math.max(targetW, targetH));
    targetW = Math.round(targetW * scale);
    targetH = Math.round(targetH * scale);
  }

  const baseCanvas = document.createElement('canvas');
  baseCanvas.width = targetW;
  baseCanvas.height = targetH;
  const bctx = baseCanvas.getContext('2d');
  if (!bctx) return { dataUrl: imageSrc, width: targetW, height: targetH };
  bctx.imageSmoothingEnabled = true;
  bctx.imageSmoothingQuality = 'high';
  bctx.drawImage(img, 0, 0, targetW, targetH);

  onProgress?.({ percent: 55, message: 'Đang tái tạo độ sắc nét và khử mờ...' });
  await new Promise((r) => setTimeout(r, 20));

  const blurCanvas = document.createElement('canvas');
  blurCanvas.width = targetW;
  blurCanvas.height = targetH;
  const blctx = blurCanvas.getContext('2d');
  if (!blctx) {
    return { dataUrl: baseCanvas.toDataURL('image/png'), width: targetW, height: targetH };
  }
  blctx.filter = mode === 'upscale2x' ? 'blur(1.1px)' : 'blur(1.4px)';
  blctx.drawImage(baseCanvas, 0, 0);

  const origData = bctx.getImageData(0, 0, targetW, targetH);
  const blurData = blctx.getImageData(0, 0, targetW, targetH);
  const o = origData.data;
  const b = blurData.data;

  const amount = (strength / 100) * (mode === 'upscale2x' ? 1.35 : 1.5);
  const threshold = 4; // tránh khuếch đại nhiễu hạt mịn

  for (let i = 0; i < o.length; i += 4) {
    for (let c = 0; c < 3; c++) {
      const diff = o[i + c] - b[i + c];
      if (Math.abs(diff) > threshold) {
        const val = o[i + c] + diff * amount;
        o[i + c] = val < 0 ? 0 : val > 255 ? 255 : val;
      }
    }
  }

  bctx.putImageData(origData, 0, 0);
  onProgress?.({ percent: 100, message: 'Hoàn tất làm nét ảnh!' });

  return {
    dataUrl: baseCanvas.toDataURL('image/png'),
    width: targetW,
    height: targetH,
  };
}
