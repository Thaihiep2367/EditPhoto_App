import { describe, expect, it } from 'vitest';
import {
  buildCombinedCurveLutTextureData,
  createDefaultCurves,
  evaluateCurveToLut,
} from '../curveLut';

describe('curveLut', () => {
  it('trả về ánh xạ tuyến tính 0..255 cho đường cong mặc định', () => {
    const lut = evaluateCurveToLut([
      { x: 0, y: 0 },
      { x: 255, y: 255 },
    ]);
    expect(lut[0]).toBe(0);
    expect(lut[128]).toBe(128);
    expect(lut[255]).toBe(255);
  });

  it('nâng điểm đen chính xác cho đường cong phim Matte', () => {
    const lut = evaluateCurveToLut([
      { x: 0, y: 24 },
      { x: 128, y: 128 },
      { x: 255, y: 245 },
    ]);
    expect(lut[0]).toBe(24);
    expect(lut[128]).toBe(128);
    expect(lut[255]).toBe(245);
  });

  it('tạo bảng texture RGBA 256x4 hợp lệ', () => {
    const data = buildCombinedCurveLutTextureData(createDefaultCurves());
    expect(data.length).toBe(256 * 4);
    expect(data[0]).toBe(0);
    expect(data[255 * 4]).toBe(255);
    expect(data[255 * 4 + 3]).toBe(255);
  });
});
