import { createDefaultAdjustments } from '../constants/presets';
import { Adjustments } from '../types/editor';
import { preloadLutImage } from './lut3d';
import { renderImageWithWebGL } from './webglColorEngine';

const THUMB_MAX_W = 180;
const THUMB_MAX_H = 120;

let cachedSrcUrl: string | null = null;
let cachedSmallImgPromise: Promise<HTMLImageElement> | null = null;
const thumbCache = new Map<string, string>();

// Hàng đợi tuần tự nhẹ để không làm nghẽn main thread hay tranh chấp WebGL context
let renderQueue: Promise<void> = Promise.resolve();

function loadSmallSourceImage(imageSrc: string): Promise<HTMLImageElement> {
  if (cachedSrcUrl === imageSrc && cachedSmallImgPromise) {
    return cachedSmallImgPromise;
  }

  // Đổi ảnh mới -> xóa cache thumbnail cũ để giải phóng RAM
  cachedSrcUrl = imageSrc;
  thumbCache.clear();

  cachedSmallImgPromise = new Promise<HTMLImageElement>((resolve, reject) => {
    const orig = new Image();
    orig.crossOrigin = 'anonymous';
    orig.onload = () => {
      const ratio = Math.min(
        1,
        THUMB_MAX_W / Math.max(1, orig.naturalWidth),
        THUMB_MAX_H / Math.max(1, orig.naturalHeight)
      );
      const w = Math.max(32, Math.round(orig.naturalWidth * ratio));
      const h = Math.max(24, Math.round(orig.naturalHeight * ratio));

      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const ctx = c.getContext('2d');
      if (!ctx) {
        resolve(orig);
        return;
      }
      ctx.imageSmoothingQuality = 'medium';
      ctx.drawImage(orig, 0, 0, w, h);

      const small = new Image();
      small.onload = () => resolve(small);
      small.onerror = () => resolve(orig);
      small.src = c.toDataURL('image/jpeg', 0.82);
    };
    orig.onerror = reject;
    orig.src = imageSrc;
  });

  return cachedSmallImgPromise;
}

export function getCachedThumb(cacheKey: string): string | null {
  return thumbCache.get(cacheKey) ?? null;
}

function buildThumbAdjustments(partial: Partial<Adjustments>): Adjustments {
  const base = createDefaultAdjustments();
  return {
    ...base,
    ...partial,
    hsl: { ...base.hsl, ...(partial.hsl ?? {}) },
    curves: { ...base.curves, ...(partial.curves ?? {}) },
    beauty: { ...base.beauty, ...(partial.beauty ?? {}) },
  };
}

/**
 * Sinh ảnh xem trước trực tiếp (JPEG ~4KB) cho 1 Preset Lightroom hoặc 1 LUT 3D trên chính ảnh hiện tại
 */
export function generateFilterThumbnail(params: {
  imageSrc: string;
  itemId: string;
  presetAdjustments?: Partial<Adjustments>;
  lutUrl?: string;
  lutSize?: number;
}): Promise<string | null> {
  const { imageSrc, itemId, presetAdjustments, lutUrl, lutSize } = params;
  const cacheKey = `${itemId}::${lutUrl ?? ''}`;

  if (cachedSrcUrl === imageSrc && thumbCache.has(cacheKey)) {
    return Promise.resolve(thumbCache.get(cacheKey)!);
  }

  return new Promise<string | null>((resolve) => {
    renderQueue = renderQueue
      .then(async () => {
        if (cachedSrcUrl === imageSrc && thumbCache.has(cacheKey)) {
          resolve(thumbCache.get(cacheKey)!);
          return;
        }

        const smallImg = await loadSmallSourceImage(imageSrc);
        if (cachedSrcUrl !== imageSrc) {
          resolve(null);
          return;
        }

        if (lutUrl) {
          await preloadLutImage(lutUrl).catch(() => null);
        }

        const adj = buildThumbAdjustments({
          ...(presetAdjustments ?? {}),
          ...(lutUrl
            ? { lutUrl, lutSize: lutSize ?? 17, lutIntensity: 100 }
            : {}),
        });

        const w = smallImg.naturalWidth || 160;
        const h = smallImg.naturalHeight || 100;

        let dataUrl: string | null = null;
        const glCanvas = renderImageWithWebGL(smallImg, w, h, adj);
        if (glCanvas) {
          dataUrl = glCanvas.toDataURL('image/jpeg', 0.76);
        } else {
          // Fallback Canvas 2D nếu máy không hỗ trợ WebGL
          const c = document.createElement('canvas');
          c.width = w;
          c.height = h;
          const ctx = c.getContext('2d');
          if (ctx) {
            ctx.drawImage(smallImg, 0, 0, w, h);
            dataUrl = c.toDataURL('image/jpeg', 0.76);
          }
        }

        if (dataUrl && cachedSrcUrl === imageSrc) {
          thumbCache.set(cacheKey, dataUrl);
        }

        // Nhường 1 frame nhẹ để UI cuộn luôn đạt 60fps
        await new Promise((r) => window.requestAnimationFrame(() => r(undefined)));
        resolve(dataUrl);
      })
      .catch(() => resolve(null));
  });
}
