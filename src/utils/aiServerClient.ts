import { AiProgress, InpaintStroke } from './aiTools';

const SERVER_URL_KEY = 'lumina-ai-server-url';
export const DEFAULT_AI_SERVER_URL = 'http://localhost:8000';

export interface AiServerHealth {
  ok: boolean;
  device: string;
  cuda: boolean;
  lama: boolean;
  error?: string;
}

export function getSavedAiServerUrl(): string {
  try {
    return localStorage.getItem(SERVER_URL_KEY) || DEFAULT_AI_SERVER_URL;
  } catch {
    return DEFAULT_AI_SERVER_URL;
  }
}

export function saveAiServerUrl(url: string): void {
  try {
    localStorage.setItem(SERVER_URL_KEY, url.trim().replace(/\/+$/, ''));
  } catch {
    // ignore
  }
}

function normalizeUrl(url: string): string {
  return url.trim().replace(/\/+$/, '');
}

function dataUrlToBlob(dataUrl: string): Promise<Blob> {
  return fetch(dataUrl).then((r) => r.blob());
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

export async function checkAiServerHealth(serverUrl: string): Promise<AiServerHealth> {
  const base = normalizeUrl(serverUrl);
  if (!base) {
    return { ok: false, device: '', cuda: false, lama: false, error: 'Chưa nhập địa chỉ máy chủ.' };
  }
  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 5000);
    const res = await fetch(`${base}/health`, { signal: controller.signal });
    window.clearTimeout(timer);
    if (!res.ok) {
      return { ok: false, device: '', cuda: false, lama: false, error: `Máy chủ trả về lỗi ${res.status}` };
    }
    const data = await res.json();
    return {
      ok: data.status === 'ok',
      device: data.device || 'CPU',
      cuda: Boolean(data.cuda),
      lama: Boolean(data.models?.lama),
    };
  } catch {
    return {
      ok: false,
      device: '',
      cuda: false,
      lama: false,
      error: 'Không kết nối được máy chủ AI. Hãy kiểm tra server đã bật chưa.',
    };
  }
}

export async function runServerInpaint(
  serverUrl: string,
  imageSrc: string,
  strokes: InpaintStroke[],
  onProgress?: (p: AiProgress) => void
): Promise<string> {
  const base = normalizeUrl(serverUrl);
  onProgress?.({ percent: 20, message: 'Đang tạo mặt nạ vùng xóa và gửi tới máy chủ AI...' });

  const img = await loadHtmlImage(imageSrc);
  const w = img.naturalWidth;
  const h = img.naturalHeight;

  const maskCanvas = document.createElement('canvas');
  maskCanvas.width = w;
  maskCanvas.height = h;
  const mctx = maskCanvas.getContext('2d')!;
  mctx.fillStyle = '#000000';
  mctx.fillRect(0, 0, w, h);

  const sf = Math.max(w, h) / 1000;
  mctx.lineCap = 'round';
  mctx.lineJoin = 'round';
  mctx.strokeStyle = '#ffffff';
  for (const s of strokes) {
    if (s.points.length === 0) continue;
    mctx.lineWidth = Math.max(4, s.size * sf);
    mctx.beginPath();
    mctx.moveTo(s.points[0].x * w, s.points[0].y * h);
    if (s.points.length === 1) {
      mctx.lineTo(s.points[0].x * w + 0.1, s.points[0].y * h + 0.1);
    } else {
      for (let i = 1; i < s.points.length; i++) {
        mctx.lineTo(s.points[i].x * w, s.points[i].y * h);
      }
    }
    mctx.stroke();
  }

  const [imgBlob, maskBlob] = await Promise.all([
    dataUrlToBlob(imageSrc),
    new Promise<Blob>((resolve, reject) =>
      maskCanvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Mask error'))), 'image/png')
    ),
  ]);

  const form = new FormData();
  form.append('image', imgBlob, 'image.png');
  form.append('mask', maskBlob, 'mask.png');

  onProgress?.({ percent: 55, message: 'Máy chủ AI LaMa đang xóa vật thể...' });
  const res = await fetch(`${base}/api/inpaint`, {
    method: 'POST',
    body: form,
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(errText || `Lỗi máy chủ AI (${res.status})`);
  }

  onProgress?.({ percent: 92, message: 'Đang nhận ảnh kết quả từ máy chủ...' });
  const outBlob = await res.blob();
  const dataUrl = await blobToDataUrl(outBlob);
  onProgress?.({ percent: 100, message: 'Máy chủ AI đã xóa vật thể thành công!' });
  return dataUrl;
}

export async function runServerUpscale(
  serverUrl: string,
  imageSrc: string,
  scale: 2 | 4 = 2,
  onProgress?: (p: AiProgress) => void
): Promise<{ dataUrl: string; width: number; height: number }> {
  const base = normalizeUrl(serverUrl);
  onProgress?.({ percent: 25, message: `Đang gửi ảnh tới máy chủ AI để phóng to ${scale}x...` });

  const imgBlob = await dataUrlToBlob(imageSrc);
  const form = new FormData();
  form.append('image', imgBlob, 'image.png');
  form.append('scale', String(scale));

  onProgress?.({ percent: 60, message: `Máy chủ AI đang nâng độ phân giải ${scale}x...` });
  const res = await fetch(`${base}/api/upscale`, {
    method: 'POST',
    body: form,
  });

  if (!res.ok) {
    throw new Error(`Lỗi máy chủ AI (${res.status})`);
  }

  const outBlob = await res.blob();
  const dataUrl = await blobToDataUrl(outBlob);
  const outImg = await loadHtmlImage(dataUrl);
  onProgress?.({ percent: 100, message: `Đã tăng độ phân giải lên ${outImg.naturalWidth} × ${outImg.naturalHeight} px!` });

  return {
    dataUrl,
    width: outImg.naturalWidth,
    height: outImg.naturalHeight,
  };
}
