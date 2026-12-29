import { describe, expect, it } from 'vitest';
import { computeAutoToneFromRgba, computeHistogramFromRgba } from '../autoTone';

describe('autoTone & histogram', () => {
  it('tính biểu đồ Histogram 64 cột chuẩn hóa 0..1 chính xác', () => {
    // 4 pixel màu trắng (255,255,255,255)
    const rgba = new Uint8ClampedArray([
      255, 255, 255, 255,
      255, 255, 255, 255,
      0, 0, 0, 255,
      128, 128, 128, 255,
    ]);
    const h = computeHistogramFromRgba(rgba);
    expect(h.r.length).toBe(64);
    expect(h.luma[63]).toBe(1); // bin sáng nhất có 2 pixel (max = 2)
    expect(h.luma[0]).toBe(0.5); // bin tối nhất có 1 pixel
  });

  it('tự động nâng phơi sáng cho ảnh bị tối và khử ám xanh lạnh', () => {
    // Ảnh tối bị ám xanh dương (R=30, G=45, B=80)
    const pixels = new Uint8ClampedArray(100 * 4);
    for (let i = 0; i < 100; i++) {
      pixels[i * 4] = 30;
      pixels[i * 4 + 1] = 45;
      pixels[i * 4 + 2] = 80;
      pixels[i * 4 + 3] = 255;
    }

    const res = computeAutoToneFromRgba(pixels);
    expect(res.patch.exposure).toBeGreaterThan(20);
    expect(res.patch.temperature).toBeGreaterThan(10); // tăng ấm để khử ám xanh
  });
});
