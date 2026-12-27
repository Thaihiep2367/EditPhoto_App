import { describe, expect, it } from 'vitest';
import { parseCubeLut } from '../lut3d';

describe('parseCubeLut', () => {
  it('phân tích đúng file .cube 2x2x2 chuẩn Adobe sang 2D strip RGBA', () => {
    const sampleCube = `
      TITLE "Identity 2x2x2"
      LUT_3D_SIZE 2
      0.0 0.0 0.0
      1.0 0.0 0.0
      0.0 1.0 0.0
      1.0 1.0 0.0
      0.0 0.0 1.0
      1.0 0.0 1.0
      0.0 1.0 1.0
      1.0 1.0 1.0
    `;

    const lut = parseCubeLut(sampleCube, 'fallback.cube');
    expect(lut.title).toBe('Identity 2x2x2');
    expect(lut.size).toBe(2);
    expect(lut.width).toBe(4);
    expect(lut.height).toBe(2);
    expect(lut.rgba.length).toBe(4 * 2 * 4);

    // Điểm (r=1, g=0, b=0) -> px=1, py=0 -> RGB=(255, 0, 0)
    const oRed = (0 * 4 + 1) * 4;
    expect(lut.rgba[oRed]).toBe(255);
    expect(lut.rgba[oRed + 1]).toBe(0);
    expect(lut.rgba[oRed + 2]).toBe(0);

    // Điểm (r=1, g=1, b=1) -> px=3, py=1 -> RGB=(255, 255, 255)
    const oWhite = (1 * 4 + 3) * 4;
    expect(lut.rgba[oWhite]).toBe(255);
    expect(lut.rgba[oWhite + 1]).toBe(255);
    expect(lut.rgba[oWhite + 2]).toBe(255);
  });
});
