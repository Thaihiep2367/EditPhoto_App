import React, { useMemo, useRef, useState } from 'react';
import { CurveChannel, CurvePoint } from '../../types/editor';
import { evaluateCurveToLut } from '../../utils/curveLut';

interface ToneCurveEditorProps {
  channel: CurveChannel;
  points: CurvePoint[];
  onChange: (points: CurvePoint[]) => void;
  onCommit: () => void;
}

const CHANNEL_STROKE: Record<CurveChannel, string> = {
  rgb: '#e2e8f0',
  r: '#f87171',
  g: '#4ade80',
  b: '#60a5fa',
};

const SIZE = 220;

export const ToneCurveEditor: React.FC<ToneCurveEditorProps> = ({
  channel,
  points,
  onChange,
  onCommit,
}) => {
  const svgRef = useRef<SVGSVGElement>(null);
  const [draggingIdx, setDraggingIdx] = useState<number | null>(null);

  const sorted = useMemo(
    () => [...points].sort((a, b) => a.x - b.x),
    [points]
  );

  // Tạo đường SVG từ LUT 256 điểm
  const pathD = useMemo(() => {
    const lut = evaluateCurveToLut(sorted);
    const cmds: string[] = [];
    for (let x = 0; x < 256; x += 2) {
      const sx = (x / 255) * SIZE;
      const sy = ((255 - lut[x]) / 255) * SIZE;
      cmds.push(`${x === 0 ? 'M' : 'L'}${sx.toFixed(1)},${sy.toFixed(1)}`);
    }
    const lastY = ((255 - lut[255]) / 255) * SIZE;
    cmds.push(`L${SIZE},${lastY.toFixed(1)}`);
    return cmds.join(' ');
  }, [sorted]);

  const clientToCurvePoint = (clientX: number, clientY: number): CurvePoint => {
    const svg = svgRef.current;
    if (!svg) return { x: 0, y: 0 };
    const rect = svg.getBoundingClientRect();
    const nx = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    const ny = Math.max(0, Math.min(1, (clientY - rect.top) / rect.height));
    return {
      x: Math.round(nx * 255),
      y: Math.round((1 - ny) * 255),
    };
  };

  const handleSvgPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    const pt = clientToCurvePoint(e.clientX, e.clientY);

    // Kiểm tra xem có chạm gần điểm có sẵn không
    let hitIdx = -1;
    let minDist = 22;
    sorted.forEach((p, i) => {
      const d = Math.hypot(p.x - pt.x, p.y - pt.y);
      if (d < minDist) {
        minDist = d;
        hitIdx = i;
      }
    });

    onCommit();
    e.currentTarget.setPointerCapture(e.pointerId);

    if (hitIdx !== -1) {
      setDraggingIdx(hitIdx);
      return;
    }

    // Thêm điểm mới (giới hạn 7 điểm để đồ thị gọn dễ kéo)
    if (sorted.length < 7) {
      const next = [...sorted, pt].sort((a, b) => a.x - b.x);
      const newIdx = next.findIndex((p) => p.x === pt.x && p.y === pt.y);
      onChange(next);
      setDraggingIdx(newIdx);
    }
  };

  const handleSvgPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (draggingIdx === null) return;
    const pt = clientToCurvePoint(e.clientX, e.clientY);
    const next = [...sorted];

    // Điểm đầu (0) chỉ di chuyển dọc hoặc sát biên trái; điểm cuối (last) tương tự ở biên phải
    if (draggingIdx === 0) {
      const maxX = next.length > 1 ? Math.max(0, next[1].x - 10) : 0;
      next[0] = { x: Math.min(pt.x, maxX), y: pt.y };
    } else if (draggingIdx === next.length - 1) {
      const minX = next.length > 1 ? Math.min(255, next[next.length - 2].x + 10) : 255;
      next[draggingIdx] = { x: Math.max(pt.x, minX), y: pt.y };
    } else {
      const minX = next[draggingIdx - 1].x + 8;
      const maxX = next[draggingIdx + 1].x - 8;
      next[draggingIdx] = {
        x: Math.max(minX, Math.min(maxX, pt.x)),
        y: pt.y,
      };
    }

    onChange(next);
  };

  const handleSvgPointerUp = () => {
    setDraggingIdx(null);
  };

  const handleRemovePoint = (idx: number, e: React.MouseEvent) => {
    e.stopPropagation();
    if (idx === 0 || idx === sorted.length - 1 || sorted.length <= 2) return;
    onCommit();
    onChange(sorted.filter((_, i) => i !== idx));
  };

  return (
    <div className="space-y-2">
      <div className="flex justify-center">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${SIZE} ${SIZE}`}
          onPointerDown={handleSvgPointerDown}
          onPointerMove={handleSvgPointerMove}
          onPointerUp={handleSvgPointerUp}
          onPointerCancel={handleSvgPointerUp}
          className="w-full max-w-[240px] aspect-square rounded-xl bg-[#11131a] border border-white/12 touch-none cursor-crosshair select-none"
        >
          {/* Lưới 4x4 */}
          {[1, 2, 3].map((i) => (
            <g key={i}>
              <line
                x1={(SIZE / 4) * i}
                y1={0}
                x2={(SIZE / 4) * i}
                y2={SIZE}
                stroke="rgba(255,255,255,0.08)"
                strokeWidth="1"
              />
              <line
                x1={0}
                y1={(SIZE / 4) * i}
                x2={SIZE}
                y2={(SIZE / 4) * i}
                stroke="rgba(255,255,255,0.08)"
                strokeWidth="1"
              />
            </g>
          ))}

          {/* Đường chéo tham chiếu mặc định */}
          <line
            x1={0}
            y1={SIZE}
            x2={SIZE}
            y2={0}
            stroke="rgba(255,255,255,0.16)"
            strokeWidth="1"
            strokeDasharray="4 4"
          />

          {/* Đường cong nội suy */}
          <path
            d={pathD}
            fill="none"
            stroke={CHANNEL_STROKE[channel]}
            strokeWidth="2.2"
          />

          {/* Các điểm kiểm soát */}
          {sorted.map((pt, idx) => {
            const cx = (pt.x / 255) * SIZE;
            const cy = ((255 - pt.y) / 255) * SIZE;
            const isDragging = draggingIdx === idx;
            return (
              <circle
                key={`${idx}-${pt.x}`}
                cx={cx}
                cy={cy}
                r={isDragging ? 7 : 5.5}
                fill={isDragging ? '#6366f1' : '#ffffff'}
                stroke={CHANNEL_STROKE[channel]}
                strokeWidth="2"
                onDoubleClick={(e) => handleRemovePoint(idx, e)}
                className="cursor-grab active:cursor-grabbing"
              />
            );
          })}
        </svg>
      </div>
      <p className="text-[10.5px] text-slate-400 text-center">
        Chạm lên đường để thêm điểm · Kéo để uốn · Nhấn đúp điểm giữa để xóa
      </p>
    </div>
  );
};
