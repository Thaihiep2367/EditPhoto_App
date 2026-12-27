import { Point, TransformState } from '../types/editor';

/**
 * Chuyển tọa độ chuẩn hóa (0..1) trên khung ảnh đã xoay/lật (stage)
 * về tọa độ chuẩn hóa (0..1) trên ảnh gốc (scene) để nét vẽ, chữ, hình, mặt nạ
 * luôn xoay & lật đồng bộ với ảnh gốc.
 */
export function stageToScenePoint(pt: Point, transform: Pick<TransformState, 'rotation' | 'flipX' | 'flipY'>): Point {
  // Đưa về hệ tọa độ tâm (-0.5 .. 0.5)
  let dx = pt.x - 0.5;
  let dy = pt.y - 0.5;

  // Áp nghịch đảo xoay (rotation theo chiều kim đồng hồ: 0, 90, 180, 270)
  const rot = ((transform.rotation % 360) + 360) % 360;
  let rx = dx;
  let ry = dy;
  if (rot === 90) {
    rx = dy;
    ry = -dx;
  } else if (rot === 180) {
    rx = -dx;
    ry = -dy;
  } else if (rot === 270) {
    rx = -dy;
    ry = dx;
  }

  // Áp nghịch đảo lật (flipX / flipY được áp sau rotate trong canvas -> nghịch đảo áp trước, hoặc ngược lại tùy thứ tự draw)
  // Trong canvasEngine: ctx.rotate(rot) rồi ctx.scale(flipX?-1:1, flipY?-1:1)
  // Nghĩa là điểm p_scene -> scale(flip) -> rotate(rot) -> p_stage.
  // Do đó nghịch đảo: p_stage -> rotate(-rot) -> scale(flip) -> p_scene!
  const sx = transform.flipX ? -rx : rx;
  const sy = transform.flipY ? -ry : ry;

  return {
    x: Math.min(1, Math.max(0, sx + 0.5)),
    y: Math.min(1, Math.max(0, sy + 0.5)),
  };
}
