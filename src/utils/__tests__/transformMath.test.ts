import { describe, expect, it } from 'vitest';
import { stageToScenePoint } from '../transformMath';

describe('stageToScenePoint', () => {
  it('giữ nguyên tọa độ khi không xoay và không lật', () => {
    const p = stageToScenePoint({ x: 0.2, y: 0.8 }, { rotation: 0, flipX: false, flipY: false });
    expect(p.x).toBeCloseTo(0.2);
    expect(p.y).toBeCloseTo(0.8);
  });

  it('ánh xạ chính xác khi xoay 90° theo chiều kim đồng hồ', () => {
    // Góc trên-phải (1, 0) của stage sau xoay 90° CW tương ứng góc trên-trái (0, 0) của ảnh gốc
    const p = stageToScenePoint({ x: 1, y: 0 }, { rotation: 90, flipX: false, flipY: false });
    expect(p.x).toBeCloseTo(0);
    expect(p.y).toBeCloseTo(0);
  });

  it('ánh xạ chính xác khi xoay 180°', () => {
    const p = stageToScenePoint({ x: 0.25, y: 0.1 }, { rotation: 180, flipX: false, flipY: false });
    expect(p.x).toBeCloseTo(0.75);
    expect(p.y).toBeCloseTo(0.9);
  });

  it('ánh xạ chính xác khi lật ngang và lật dọc', () => {
    const p = stageToScenePoint({ x: 0.2, y: 0.3 }, { rotation: 0, flipX: true, flipY: true });
    expect(p.x).toBeCloseTo(0.8);
    expect(p.y).toBeCloseTo(0.7);
  });
});
