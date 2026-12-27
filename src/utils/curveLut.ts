import { CurvePoint, ToneCurves } from '../types/editor';

export const DEFAULT_CURVE_POINTS: CurvePoint[] = [
  { x: 0, y: 0 },
  { x: 255, y: 255 },
];

export function createDefaultCurves(): ToneCurves {
  return {
    rgb: [
      { x: 0, y: 0 },
      { x: 255, y: 255 },
    ],
    r: [
      { x: 0, y: 0 },
      { x: 255, y: 255 },
    ],
    g: [
      { x: 0, y: 0 },
      { x: 255, y: 255 },
    ],
    b: [
      { x: 0, y: 0 },
      { x: 255, y: 255 },
    ],
  };
}

/**
 * Nội suy đường cong mượt kiểu Monotone Cubic Spline (Fritsch-Carlson)
 * giống Adobe Lightroom — không bị vọt lố (overshoot) ở các góc.
 */
export function evaluateCurveToLut(rawPoints: CurvePoint[]): Uint8Array {
  const lut = new Uint8Array(256);
  const pts = [...rawPoints]
    .map((p) => ({
      x: Math.max(0, Math.min(255, p.x)),
      y: Math.max(0, Math.min(255, p.y)),
    }))
    .sort((a, b) => a.x - b.x);

  // Loại bỏ điểm trùng X để tránh chia cho 0
  const unique: CurvePoint[] = [];
  for (const p of pts) {
    if (unique.length === 0 || Math.abs(p.x - unique[unique.length - 1].x) >= 0.5) {
      unique.push(p);
    } else {
      unique[unique.length - 1] = p;
    }
  }

  if (unique.length === 0) {
    for (let i = 0; i < 256; i++) lut[i] = i;
    return lut;
  }

  if (unique.length === 1) {
    lut.fill(Math.round(unique[0].y));
    return lut;
  }

  const n = unique.length;
  const xs = unique.map((p) => p.x);
  const ys = unique.map((p) => p.y);

  const d: number[] = [];
  const m: number[] = new Array(n).fill(0);

  for (let i = 0; i < n - 1; i++) {
    d.push((ys[i + 1] - ys[i]) / (xs[i + 1] - xs[i]));
  }

  m[0] = d[0];
  for (let i = 1; i < n - 1; i++) {
    if (d[i - 1] * d[i] <= 0) {
      m[i] = 0;
    } else {
      m[i] = (d[i - 1] + d[i]) * 0.5;
    }
  }
  m[n - 1] = d[n - 2];

  // Đảm bảo tính đơn điệu (Fritsch-Carlson)
  for (let i = 0; i < n - 1; i++) {
    if (Math.abs(d[i]) < 1e-6) {
      m[i] = 0;
      m[i + 1] = 0;
    } else {
      const a = m[i] / d[i];
      const b = m[i + 1] / d[i];
      const h = Math.hypot(a, b);
      if (h > 3) {
        const t = 3 / h;
        m[i] = t * a * d[i];
        m[i + 1] = t * b * d[i];
      }
    }
  }

  let seg = 0;
  for (let x = 0; x < 256; x++) {
    if (x <= xs[0]) {
      lut[x] = Math.max(0, Math.min(255, Math.round(ys[0])));
      continue;
    }
    if (x >= xs[n - 1]) {
      lut[x] = Math.max(0, Math.min(255, Math.round(ys[n - 1])));
      continue;
    }
    while (seg < n - 2 && x > xs[seg + 1]) {
      seg++;
    }
    const dx = xs[seg + 1] - xs[seg];
    const t = (x - xs[seg]) / dx;
    const t2 = t * t;
    const t3 = t2 * t;
    const h00 = 2 * t3 - 3 * t2 + 1;
    const h10 = t3 - 2 * t2 + t;
    const h01 = -2 * t3 + 3 * t2;
    const h11 = t3 - t2;

    const val = h00 * ys[seg] + h10 * dx * m[seg] + h01 * ys[seg + 1] + h11 * dx * m[seg + 1];
    lut[x] = Math.max(0, Math.min(255, Math.round(val)));
  }

  return lut;
}

/**
 * Tạo bảng RGBA 256x1 để nạp trực tiếp vào WebGL texture:
 * R = kênh Đỏ sau khi qua đường cong RGB tổng và đường cong R
 * G = kênh Xanh lá sau khi qua RGB + G
 * B = kênh Xanh dương sau khi qua RGB + B
 */
export function buildCombinedCurveLutTextureData(curves: ToneCurves): Uint8Array {
  const rgbLut = evaluateCurveToLut(curves.rgb);
  const rLut = evaluateCurveToLut(curves.r);
  const gLut = evaluateCurveToLut(curves.g);
  const bLut = evaluateCurveToLut(curves.b);

  const rgba = new Uint8Array(256 * 4);
  for (let i = 0; i < 256; i++) {
    const base = rgbLut[i];
    rgba[i * 4] = rLut[base];
    rgba[i * 4 + 1] = gLut[base];
    rgba[i * 4 + 2] = bLut[base];
    rgba[i * 4 + 3] = 255;
  }
  return rgba;
}

export function isCurveModified(points: CurvePoint[]): boolean {
  if (points.length !== 2) return true;
  return (
    Math.abs(points[0].x) > 0.5 ||
    Math.abs(points[0].y) > 0.5 ||
    Math.abs(points[1].x - 255) > 0.5 ||
    Math.abs(points[1].y - 255) > 0.5
  );
}
