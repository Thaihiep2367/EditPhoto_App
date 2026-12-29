export type BgReplaceMode =
  | { type: 'transparent' }
  | { type: 'blur'; origSrc: string; blurPx: number }
  | { type: 'solid'; color: string }
  | { type: 'gradient'; from: string; to: string }
  | { type: 'image'; bgSrc: string };

export const STUDIO_BG_PRESETS: Array<
  | { id: string; label: string; type: 'solid'; color: string }
  | { id: string; label: string; type: 'gradient'; from: string; to: string }
> = [
  { id: 'white', label: 'Trắng', type: 'solid', color: '#ffffff' },
  { id: 'id-blue', label: 'Xanh thẻ', type: 'solid', color: '#1d6ce0' },
  { id: 'gray', label: 'Xám Studio', type: 'solid', color: '#334155' },
  { id: 'dark', label: 'Đen', type: 'solid', color: '#0f172a' },
  { id: 'sunset', label: 'Hoàng hôn', type: 'gradient', from: '#f97316', to: '#ec4899' },
  { id: 'pastel', label: 'Pastel', type: 'gradient', from: '#fbcfe8', to: '#bae6fd' },
  { id: 'studio-blue', label: 'Xanh dịu', type: 'gradient', from: '#0ea5e9', to: '#1e3a8a' },
  { id: 'neon', label: 'Tím Neon', type: 'gradient', from: '#6366f1', to: '#a855f7' },
];

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

/**
 * Ghép ảnh chủ thể đã tách nền (cutoutSrc) lên phông nền mới:
 * - Xóa phông mờ DSLR (blur nền gốc)
 * - Nền màu trơn / Gradient Studio
 * - Ảnh nền tùy chọn
 */
export async function composeCutoutWithBackground(
  cutoutSrc: string,
  mode: BgReplaceMode
): Promise<string> {
  if (mode.type === 'transparent') return cutoutSrc;

  const fg = await loadImage(cutoutSrc);
  const w = fg.naturalWidth;
  const h = fg.naturalHeight;

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return cutoutSrc;

  if (mode.type === 'solid') {
    ctx.fillStyle = mode.color;
    ctx.fillRect(0, 0, w, h);
  } else if (mode.type === 'gradient') {
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, mode.from);
    grad.addColorStop(1, mode.to);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
  } else if (mode.type === 'blur') {
    const orig = await loadImage(mode.origSrc);
    ctx.save();
    const pad = Math.ceil(mode.blurPx * 1.4);
    ctx.filter = `blur(${mode.blurPx}px)`;
    ctx.drawImage(orig, -pad, -pad, w + pad * 2, h + pad * 2);
    ctx.restore();
  } else if (mode.type === 'image') {
    const bg = await loadImage(mode.bgSrc);
    // Cover-fit ảnh nền vào khung ảnh chính
    const scale = Math.max(w / bg.naturalWidth, h / bg.naturalHeight);
    const dw = bg.naturalWidth * scale;
    const dh = bg.naturalHeight * scale;
    ctx.drawImage(bg, (w - dw) / 2, (h - dh) / 2, dw, dh);
  }

  // Vẽ chủ thể nét căng lên trên phông nền
  ctx.drawImage(fg, 0, 0, w, h);
  return canvas.toDataURL('image/png');
}
