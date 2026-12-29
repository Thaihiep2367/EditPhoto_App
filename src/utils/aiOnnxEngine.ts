import { AiProgress, InpaintStroke } from './aiTools';

const MODEL_CACHE_NAME = 'lumina-onnx-models-v1';

export const ONNX_MODELS = {
  lama: {
    key: 'lama_fp32.onnx',
    label: 'LaMa Inpainting (~198 MB)',
    url: 'https://huggingface.co/Carve/LaMa-ONNX/resolve/main/lama_fp32.onnx',
  },
  upscale: {
    key: 'realesr-general-x4v3.onnx',
    label: 'Real-ESRGAN v3 (~4.6 MB)',
    url: 'https://huggingface.co/Heliosoph/realesrgan-onnx/resolve/main/realesr-general-x4v3.onnx',
  },
} as const;

export type OnnxModelId = keyof typeof ONNX_MODELS;

// Cache phiên InferenceSession trong RAM để không khởi tạo lại mỗi lần nhấn
const sessionCache = new Map<string, unknown>();

function loadHtmlImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

export async function isOnnxModelCached(modelId: OnnxModelId): Promise<boolean> {
  if (typeof caches === 'undefined') return false;
  try {
    const cache = await caches.open(MODEL_CACHE_NAME);
    const match = await cache.match(ONNX_MODELS[modelId].key);
    return Boolean(match);
  } catch {
    return false;
  }
}

export async function saveLocalOnnxModel(
  modelId: OnnxModelId,
  buffer: ArrayBuffer
): Promise<void> {
  if (typeof caches === 'undefined') return;
  const cache = await caches.open(MODEL_CACHE_NAME);
  await cache.put(
    ONNX_MODELS[modelId].key,
    new Response(buffer, {
      headers: { 'Content-Type': 'application/octet-stream' },
    })
  );
  sessionCache.delete(modelId);
}

export async function clearOnnxModelCache(modelId: OnnxModelId): Promise<void> {
  sessionCache.delete(modelId);
  if (typeof caches === 'undefined') return;
  const cache = await caches.open(MODEL_CACHE_NAME);
  await cache.delete(ONNX_MODELS[modelId].key);
}

async function fetchOrLoadModelBytes(
  modelId: OnnxModelId,
  onProgress?: (p: AiProgress) => void,
  signal?: AbortSignal
): Promise<Uint8Array> {
  const meta = ONNX_MODELS[modelId];

  if (typeof caches !== 'undefined') {
    try {
      const cache = await caches.open(MODEL_CACHE_NAME);
      const cached = await cache.match(meta.key);
      if (cached) {
        onProgress?.({ percent: 25, message: `Đang nạp ${meta.label} từ bộ nhớ đệm...` });
        return new Uint8Array(await cached.arrayBuffer());
      }
    } catch {
      // ignore cache read error
    }
  }

  onProgress?.({ percent: 5, message: `Đang tải ${meta.label} (chỉ tải 1 lần đầu)...` });
  const response = await fetch(meta.url, { signal });
  if (!response.ok) {
    throw new Error(`Không tải được model (${response.status}). Bạn có thể nạp file .onnx thủ công hoặc dùng Máy chủ AI.`);
  }

  const total = Number(response.headers.get('content-length') || 0);
  const reader = response.body?.getReader();
  let bytes: Uint8Array;

  if (reader) {
    const chunks: Uint8Array[] = [];
    let received = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        chunks.push(value);
        received += value.byteLength;
        if (total > 0) {
          const pct = Math.min(60, Math.round(5 + (received / total) * 55));
          const mb = (received / 1024 / 1024).toFixed(1);
          const totalMb = (total / 1024 / 1024).toFixed(1);
          onProgress?.({
            percent: pct,
            message: `Đang tải model AI: ${mb} / ${totalMb} MB...`,
          });
        }
      }
    }
    bytes = new Uint8Array(received);
    let offset = 0;
    for (const c of chunks) {
      bytes.set(c, offset);
      offset += c.byteLength;
    }
  } else {
    bytes = new Uint8Array(await response.arrayBuffer());
  }

  // Lưu vào Cache Storage cho các lần sau
  if (typeof caches !== 'undefined') {
    try {
      const cache = await caches.open(MODEL_CACHE_NAME);
      await cache.put(
        meta.key,
        new Response(bytes.slice().buffer, {
          headers: { 'Content-Type': 'application/octet-stream' },
        })
      );
    } catch {
      // ignore quota error
    }
  }

  return bytes;
}

async function getOnnxSession(
  modelId: OnnxModelId,
  onProgress?: (p: AiProgress) => void,
  signal?: AbortSignal
) {
  const ort = await import('onnxruntime-web');
  // Nạp file WASM từ CDN jsDelivr để tránh vượt giới hạn 25 MiB/file của Cloudflare Pages
  ort.env.wasm.wasmPaths = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.21.0/dist/';

  const existing = sessionCache.get(modelId);
  if (existing) {
    return { ort, session: existing as Awaited<ReturnType<typeof ort.InferenceSession.create>> };
  }

  const bytes = await fetchOrLoadModelBytes(modelId, onProgress, signal);
  onProgress?.({ percent: 65, message: 'Đang khởi tạo mô hình AI trên trình duyệt...' });

  const hasWebGpu = typeof navigator !== 'undefined' && 'gpu' in navigator;
  let session: Awaited<ReturnType<typeof ort.InferenceSession.create>>;
  try {
    session = await ort.InferenceSession.create(bytes, {
      executionProviders: hasWebGpu ? ['webgpu', 'wasm'] : ['wasm'],
    });
  } catch {
    session = await ort.InferenceSession.create(bytes, {
      executionProviders: ['wasm'],
    });
  }

  sessionCache.set(modelId, session);
  return { ort, session };
}

/**
 * Tính vùng hình vuông bao quanh các nét tô + ngữ cảnh xung quanh để LaMa đạt độ nét tối đa
 */
export function computeInpaintCropBox(
  strokes: InpaintStroke[],
  imgW: number,
  imgH: number
): { x: number; y: number; size: number } {
  let minX = 1, minY = 1, maxX = 0, maxY = 0;
  let maxBrush = 0.04;
  const maxEdge = Math.max(imgW, imgH);

  for (const s of strokes) {
    maxBrush = Math.max(maxBrush, (s.size / 1000) * 1.4);
    for (const p of s.points) {
      if (p.x < minX) minX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.x > maxX) maxX = p.x;
      if (p.y > maxY) maxY = p.y;
    }
  }

  const pad = Math.max(0.14, maxBrush * 2.2);
  const bx1 = Math.max(0, Math.floor((minX - pad) * imgW));
  const by1 = Math.max(0, Math.floor((minY - pad) * imgH));
  const bx2 = Math.min(imgW, Math.ceil((maxX + pad) * imgW));
  const by2 = Math.min(imgH, Math.ceil((maxY + pad) * imgH));

  const boxW = bx2 - bx1;
  const boxH = by2 - by1;
  const size = Math.min(Math.min(imgW, imgH), Math.max(512, Math.max(boxW, boxH)));

  if (size >= maxEdge * 0.92 || imgW < 512 || imgH < 512) {
    return { x: 0, y: 0, size: 0 }; // dùng toàn bộ ảnh
  }

  const cx = (bx1 + bx2) / 2;
  const cy = (by1 + by2) / 2;
  const x = Math.max(0, Math.min(imgW - size, Math.round(cx - size / 2)));
  const y = Math.max(0, Math.min(imgH - size, Math.round(cy - size / 2)));
  return { x, y, size };
}

/**
 * Chạy AI LaMa Inpainting (ONNX 512x512) trực tiếp trong trình duyệt
 */
export async function runLamaInpaintingOnnx(
  imageSrc: string,
  strokes: InpaintStroke[],
  onProgress?: (p: AiProgress) => void,
  signal?: AbortSignal
): Promise<string> {
  const { ort, session } = await getOnnxSession('lama', onProgress, signal);

  onProgress?.({ percent: 72, message: 'Đang chuẩn bị dữ liệu ảnh & vùng xóa...' });
  const img = await loadHtmlImage(imageSrc);
  const w = img.naturalWidth;
  const h = img.naturalHeight;

  const crop = computeInpaintCropBox(strokes, w, h);
  const sx = crop.size > 0 ? crop.x : 0;
  const sy = crop.size > 0 ? crop.y : 0;
  const sw = crop.size > 0 ? crop.size : w;
  const sh = crop.size > 0 ? crop.size : h;

  const INPUT_SIZE = 512;

  // Vẽ vùng ảnh đầu vào 512x512
  const imgCanvas = document.createElement('canvas');
  imgCanvas.width = INPUT_SIZE;
  imgCanvas.height = INPUT_SIZE;
  const ictx = imgCanvas.getContext('2d')!;
  ictx.drawImage(img, sx, sy, sw, sh, 0, 0, INPUT_SIZE, INPUT_SIZE);
  const imgRgba = ictx.getImageData(0, 0, INPUT_SIZE, INPUT_SIZE).data;

  // Vẽ mask toàn ảnh rồi cắt cùng khung crop về 512x512
  const fullMaskCanvas = document.createElement('canvas');
  fullMaskCanvas.width = w;
  fullMaskCanvas.height = h;
  const fmctx = fullMaskCanvas.getContext('2d')!;
  const sf = Math.max(w, h) / 1000;
  fmctx.lineCap = 'round';
  fmctx.lineJoin = 'round';
  fmctx.strokeStyle = '#ffffff';
  for (const s of strokes) {
    if (s.points.length === 0) continue;
    fmctx.lineWidth = Math.max(4, s.size * sf);
    fmctx.beginPath();
    fmctx.moveTo(s.points[0].x * w, s.points[0].y * h);
    if (s.points.length === 1) {
      fmctx.lineTo(s.points[0].x * w + 0.1, s.points[0].y * h + 0.1);
    } else {
      for (let i = 1; i < s.points.length; i++) {
        fmctx.lineTo(s.points[i].x * w, s.points[i].y * h);
      }
    }
    fmctx.stroke();
  }

  const maskCanvas = document.createElement('canvas');
  maskCanvas.width = INPUT_SIZE;
  maskCanvas.height = INPUT_SIZE;
  const mctx = maskCanvas.getContext('2d')!;
  mctx.drawImage(fullMaskCanvas, sx, sy, sw, sh, 0, 0, INPUT_SIZE, INPUT_SIZE);
  const maskRgba = mctx.getImageData(0, 0, INPUT_SIZE, INPUT_SIZE).data;

  const plane = INPUT_SIZE * INPUT_SIZE;
  const imgFloat = new Float32Array(3 * plane);
  const maskFloat = new Float32Array(plane);

  for (let i = 0; i < plane; i++) {
    imgFloat[i] = imgRgba[i * 4] / 255;
    imgFloat[plane + i] = imgRgba[i * 4 + 1] / 255;
    imgFloat[2 * plane + i] = imgRgba[i * 4 + 2] / 255;
    maskFloat[i] = maskRgba[i * 4 + 3] > 20 ? 1 : 0;
  }

  const inputNames = session.inputNames;
  const imageInputName = inputNames.find((n) => n.toLowerCase().includes('image')) ?? inputNames[0];
  const maskInputName = inputNames.find((n) => n.toLowerCase().includes('mask')) ?? inputNames[1];

  const feeds: Record<string, InstanceType<typeof ort.Tensor>> = {
    [imageInputName]: new ort.Tensor('float32', imgFloat, [1, 3, INPUT_SIZE, INPUT_SIZE]),
    [maskInputName]: new ort.Tensor('float32', maskFloat, [1, 1, INPUT_SIZE, INPUT_SIZE]),
  };

  onProgress?.({ percent: 82, message: 'AI LaMa đang tái tạo chi tiết vùng đã tô...' });
  const results = await session.run(feeds);
  const outputTensor = results[session.outputNames[0]];
  const outData = outputTensor.data as Float32Array;

  // Kiểm tra xem model xuất [0..1] hay [0..255]
  let maxVal = 0;
  for (let i = 0; i < Math.min(2000, outData.length); i++) {
    if (outData[i] > maxVal) maxVal = outData[i];
  }
  const mul = maxVal <= 1.5 ? 255 : 1;

  const patch512 = document.createElement('canvas');
  patch512.width = INPUT_SIZE;
  patch512.height = INPUT_SIZE;
  const p512Ctx = patch512.getContext('2d')!;
  const outImgData = p512Ctx.createImageData(INPUT_SIZE, INPUT_SIZE);
  for (let i = 0; i < plane; i++) {
    outImgData.data[i * 4] = Math.max(0, Math.min(255, Math.round(outData[i] * mul)));
    outImgData.data[i * 4 + 1] = Math.max(0, Math.min(255, Math.round(outData[plane + i] * mul)));
    outImgData.data[i * 4 + 2] = Math.max(0, Math.min(255, Math.round(outData[2 * plane + i] * mul)));
    outImgData.data[i * 4 + 3] = 255;
  }
  p512Ctx.putImageData(outImgData, 0, 0);

  onProgress?.({ percent: 94, message: 'Đang ghép vùng AI vào ảnh độ phân giải gốc...' });

  // Ghép mượt chỉ đúng vùng mask vào ảnh gốc
  const outCanvas = document.createElement('canvas');
  outCanvas.width = w;
  outCanvas.height = h;
  const octx = outCanvas.getContext('2d')!;
  octx.drawImage(img, 0, 0, w, h);

  const blendedPatch = document.createElement('canvas');
  blendedPatch.width = w;
  blendedPatch.height = h;
  const bctx = blendedPatch.getContext('2d')!;
  bctx.imageSmoothingQuality = 'high';
  bctx.drawImage(patch512, 0, 0, INPUT_SIZE, INPUT_SIZE, sx, sy, sw, sh);

  // Làm mềm biên mask khi ghép
  const softMask = document.createElement('canvas');
  softMask.width = w;
  softMask.height = h;
  const smctx = softMask.getContext('2d')!;
  smctx.filter = `blur(${Math.max(2, 3.5 * sf)}px)`;
  smctx.drawImage(fullMaskCanvas, 0, 0);

  bctx.globalCompositeOperation = 'destination-in';
  bctx.drawImage(softMask, 0, 0);
  octx.drawImage(blendedPatch, 0, 0);

  onProgress?.({ percent: 100, message: 'AI LaMa đã xóa vật thể thành công!' });
  return outCanvas.toDataURL('image/png');
}

/**
 * Chạy AI Super-Resolution (Real-ESRGAN ONNX) theo từng ô (tile-based) để không tràn RAM trình duyệt
 */
export async function runSuperResOnnx(
  imageSrc: string,
  targetScale: 2 | 4 = 2,
  onProgress?: (p: AiProgress) => void,
  signal?: AbortSignal
): Promise<{ dataUrl: string; width: number; height: number }> {
  const { ort, session } = await getOnnxSession('upscale', onProgress, signal);

  const img = await loadHtmlImage(imageSrc);
  const w = img.naturalWidth;
  const h = img.naturalHeight;

  // Giới hạn ảnh đầu vào để đảm bảo chạy ổn trên trình duyệt
  const maxInEdge = 768;
  const preScale = Math.max(w, h) > maxInEdge ? maxInEdge / Math.max(w, h) : 1;
  const workW = Math.max(16, Math.round(w * preScale));
  const workH = Math.max(16, Math.round(h * preScale));

  const srcCanvas = document.createElement('canvas');
  srcCanvas.width = workW;
  srcCanvas.height = workH;
  const sctx = srcCanvas.getContext('2d')!;
  sctx.drawImage(img, 0, 0, workW, workH);

  const TILE = 128;
  const cols = Math.ceil(workW / TILE);
  const rows = Math.ceil(workH / TILE);
  const totalTiles = cols * rows;

  let modelScale = 4;
  let outCanvas: HTMLCanvasElement | null = null;
  let octx: CanvasRenderingContext2D | null = null;
  const inputName = session.inputNames[0];
  const outputName = session.outputNames[0];

  let doneTiles = 0;

  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      if (signal?.aborted) {
        throw new DOMException('Đã hủy xử lý AI.', 'AbortError');
      }
      const tx = col * TILE;
      const ty = row * TILE;
      const tw = Math.min(TILE, workW - tx);
      const th = Math.min(TILE, workH - ty);

      const tileCanvas = document.createElement('canvas');
      tileCanvas.width = TILE;
      tileCanvas.height = TILE;
      const tctx = tileCanvas.getContext('2d')!;
      tctx.drawImage(srcCanvas, tx, ty, tw, th, 0, 0, tw, th);

      const rgba = tctx.getImageData(0, 0, TILE, TILE).data;
      const plane = TILE * TILE;
      const inputFloat = new Float32Array(3 * plane);
      for (let i = 0; i < plane; i++) {
        inputFloat[i] = rgba[i * 4] / 255;
        inputFloat[plane + i] = rgba[i * 4 + 1] / 255;
        inputFloat[2 * plane + i] = rgba[i * 4 + 2] / 255;
      }

      const tensor = new ort.Tensor('float32', inputFloat, [1, 3, TILE, TILE]);
      const res = await session.run({ [inputName]: tensor });
      const outTensor = res[outputName];
      const outH = outTensor.dims[2];
      const outW = outTensor.dims[3];
      modelScale = Math.max(1, Math.round(outW / TILE));

      if (!outCanvas) {
        outCanvas = document.createElement('canvas');
        outCanvas.width = workW * modelScale;
        outCanvas.height = workH * modelScale;
        octx = outCanvas.getContext('2d')!;
      }

      const outData = outTensor.data as Float32Array;
      const outPlane = outW * outH;
      const tileOut = document.createElement('canvas');
      tileOut.width = outW;
      tileOut.height = outH;
      const toCtx = tileOut.getContext('2d')!;
      const imgData = toCtx.createImageData(outW, outH);
      for (let i = 0; i < outPlane; i++) {
        imgData.data[i * 4] = Math.max(0, Math.min(255, Math.round(outData[i] * 255)));
        imgData.data[i * 4 + 1] = Math.max(0, Math.min(255, Math.round(outData[outPlane + i] * 255)));
        imgData.data[i * 4 + 2] = Math.max(0, Math.min(255, Math.round(outData[2 * outPlane + i] * 255)));
        imgData.data[i * 4 + 3] = 255;
      }
      toCtx.putImageData(imgData, 0, 0);

      octx!.drawImage(
        tileOut,
        0,
        0,
        tw * modelScale,
        th * modelScale,
        tx * modelScale,
        ty * modelScale,
        tw * modelScale,
        th * modelScale
      );

      doneTiles++;
      const pct = Math.min(95, Math.round(68 + (doneTiles / totalTiles) * 27));
      onProgress?.({
        percent: pct,
        message: `AI đang tái tạo chi tiết (${doneTiles}/${totalTiles} vùng)...`,
      });
    }
  }

  const finalW = Math.min(3840, Math.round(w * targetScale));
  const finalH = Math.min(3840, Math.round(h * targetScale));
  const finalCanvas = document.createElement('canvas');
  finalCanvas.width = finalW;
  finalCanvas.height = finalH;
  const fctx = finalCanvas.getContext('2d')!;
  fctx.imageSmoothingQuality = 'high';
  fctx.drawImage(outCanvas!, 0, 0, finalW, finalH);

  onProgress?.({ percent: 100, message: `Đã tăng độ phân giải AI lên ${finalW} × ${finalH} px!` });
  return {
    dataUrl: finalCanvas.toDataURL('image/png'),
    width: finalW,
    height: finalH,
  };
}
