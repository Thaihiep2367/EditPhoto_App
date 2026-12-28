// Chỉ số 468 điểm mốc khuôn mặt chuẩn MediaPipe Face Landmarker
const FACE_OVAL_IDX = [
  10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288,
  397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136,
  172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109,
];

const LEFT_EYE_IDX = [
  33, 246, 161, 160, 159, 158, 157, 173, 133, 155, 154, 153, 145, 144, 163, 7,
];

const RIGHT_EYE_IDX = [
  263, 466, 388, 387, 386, 385, 384, 398, 362, 382, 381, 380, 374, 373, 390, 249,
];

const LIPS_OUTER_IDX = [
  61, 185, 40, 39, 37, 0, 267, 269, 270, 409, 291, 375, 321, 405, 314, 17, 84, 181, 91, 146,
];

const LIPS_INNER_IDX = [
  78, 191, 80, 81, 82, 13, 312, 311, 310, 415, 308, 324, 318, 402, 317, 14, 87, 178, 88, 95,
];

export interface FaceMaskResult {
  faceCount: number;
  canvas: HTMLCanvasElement | null; // R = da mặt, G = môi, B = mắt
}

const faceMaskCache = new Map<string, FaceMaskResult>();
let landmarkerPromise: Promise<unknown> | null = null;

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

async function getFaceLandmarker() {
  if (!landmarkerPromise) {
    landmarkerPromise = (async () => {
      const vision = await import('@mediapipe/tasks-vision');
      const fileset = await vision.FilesetResolver.forVisionTasks(
        'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.21/wasm'
      );
      return vision.FaceLandmarker.createFromOptions(fileset, {
        baseOptions: {
          modelAssetPath:
            'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task',
          delegate: 'GPU',
        },
        runningMode: 'IMAGE',
        numFaces: 5,
      });
    })().catch((err) => {
      landmarkerPromise = null;
      throw err;
    });
  }
  return landmarkerPromise as Promise<{
    detect(image: HTMLImageElement | HTMLCanvasElement): {
      faceLandmarks?: Array<Array<{ x: number; y: number; z?: number }>>;
    };
  }>;
}

function drawPolygon(
  ctx: CanvasRenderingContext2D,
  landmarks: Array<{ x: number; y: number }>,
  indices: number[],
  w: number,
  h: number
) {
  if (indices.length === 0) return;
  ctx.beginPath();
  const first = landmarks[indices[0]];
  ctx.moveTo(first.x * w, first.y * h);
  for (let i = 1; i < indices.length; i++) {
    const p = landmarks[indices[i]];
    ctx.lineTo(p.x * w, p.y * h);
  }
  ctx.closePath();
}

function renderChannelMask(
  w: number,
  h: number,
  drawFn: (ctx: CanvasRenderingContext2D) => void,
  blurPx: number
): Uint8ClampedArray {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  if (blurPx > 0) ctx.filter = `blur(${blurPx}px)`;
  drawFn(ctx);
  return ctx.getImageData(0, 0, w, h).data;
}

export function getCachedFaceMask(imageSrc: string | null | undefined): FaceMaskResult | null {
  if (!imageSrc) return null;
  return faceMaskCache.get(imageSrc) ?? null;
}

/**
 * Quét khuôn mặt bằng MediaPipe Face Landmarker và dựng Face Mask 3 kênh RGB:
 * - Kênh R: Vùng da mặt (đã đục trừ mắt & môi)
 * - Kênh G: Vùng môi (outer lip trừ inner lip)
 * - Kênh B: Vùng mắt trái & mắt phải
 */
export async function detectFaceMask(
  imageSrc: string,
  forceRefresh = false
): Promise<FaceMaskResult> {
  if (!forceRefresh && faceMaskCache.has(imageSrc)) {
    return faceMaskCache.get(imageSrc)!;
  }

  const img = await loadImage(imageSrc);
  const landmarker = await getFaceLandmarker();
  const result = landmarker.detect(img);
  const faces = result.faceLandmarks ?? [];

  if (faces.length === 0) {
    const empty: FaceMaskResult = { faceCount: 0, canvas: null };
    faceMaskCache.set(imageSrc, empty);
    return empty;
  }

  // Tạo mask ở độ phân giải vừa đủ (tối đa 512px) để nạp GPU tức thì
  const maxDim = 512;
  const scale = Math.min(1, maxDim / Math.max(img.naturalWidth, img.naturalHeight));
  const w = Math.max(64, Math.round(img.naturalWidth * scale));
  const h = Math.max(64, Math.round(img.naturalHeight * scale));

  // Kênh R: Da mặt (Face Oval trừ mắt và môi)
  const skinRaw = renderChannelMask(
    w,
    h,
    (ctx) => {
      ctx.fillStyle = '#ffffff';
      for (const lm of faces) {
        drawPolygon(ctx, lm, FACE_OVAL_IDX, w, h);
        ctx.fill();
      }
      ctx.globalCompositeOperation = 'destination-out';
      for (const lm of faces) {
        drawPolygon(ctx, lm, LEFT_EYE_IDX, w, h);
        ctx.fill();
        drawPolygon(ctx, lm, RIGHT_EYE_IDX, w, h);
        ctx.fill();
        drawPolygon(ctx, lm, LIPS_OUTER_IDX, w, h);
        ctx.fill();
      }
    },
    Math.max(2, Math.round(w * 0.014))
  );

  // Kênh G: Môi (Outer trừ Inner)
  const lipRaw = renderChannelMask(
    w,
    h,
    (ctx) => {
      ctx.fillStyle = '#ffffff';
      for (const lm of faces) {
        drawPolygon(ctx, lm, LIPS_OUTER_IDX, w, h);
        ctx.fill();
      }
      ctx.globalCompositeOperation = 'destination-out';
      for (const lm of faces) {
        drawPolygon(ctx, lm, LIPS_INNER_IDX, w, h);
        ctx.fill();
      }
    },
    Math.max(1, Math.round(w * 0.006))
  );

  // Kênh B: Mắt
  const eyeRaw = renderChannelMask(
    w,
    h,
    (ctx) => {
      ctx.fillStyle = '#ffffff';
      for (const lm of faces) {
        drawPolygon(ctx, lm, LEFT_EYE_IDX, w, h);
        ctx.fill();
        drawPolygon(ctx, lm, RIGHT_EYE_IDX, w, h);
        ctx.fill();
      }
    },
    Math.max(1, Math.round(w * 0.005))
  );

  const outCanvas = document.createElement('canvas');
  outCanvas.width = w;
  outCanvas.height = h;
  const octx = outCanvas.getContext('2d')!;
  const combined = octx.createImageData(w, h);
  for (let i = 0; i < w * h; i++) {
    const p = i * 4;
    combined.data[p] = skinRaw[p + 3];     // R = da mặt
    combined.data[p + 1] = lipRaw[p + 3];  // G = môi
    combined.data[p + 2] = eyeRaw[p + 3];  // B = mắt
    combined.data[p + 3] = 255;
  }
  octx.putImageData(combined, 0, 0);

  const finalRes: FaceMaskResult = { faceCount: faces.length, canvas: outCanvas };
  faceMaskCache.set(imageSrc, finalRes);
  return finalRes;
}
