import { describe, expect, it } from 'vitest';
import { computeInpaintCropBox } from '../aiOnnxEngine';

describe('computeInpaintCropBox', () => {
  it('cắt khung hình vuông >= 512px bao quanh vùng tô trên ảnh lớn', () => {
    const box = computeInpaintCropBox(
      [
        {
          id: 's1',
          size: 30,
          points: [
            { x: 0.5, y: 0.5 },
            { x: 0.52, y: 0.52 },
          ],
        },
      ],
      2000,
      1500
    );

    expect(box.size).toBeGreaterThanOrEqual(512);
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.y).toBeGreaterThanOrEqual(0);
    expect(box.x + box.size).toBeLessThanOrEqual(2000);
    expect(box.y + box.size).toBeLessThanOrEqual(1500);
  });

  it('trả về size = 0 (dùng toàn ảnh) khi ảnh gốc nhỏ hơn 512px', () => {
    const box = computeInpaintCropBox(
      [{ id: 's2', size: 20, points: [{ x: 0.4, y: 0.4 }] }],
      400,
      300
    );
    expect(box.size).toBe(0);
  });
});
