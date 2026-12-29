import React, { useEffect, useState } from 'react';
import { Adjustments } from '../../types/editor';
import { computeHistogramFromRgba, HistogramData } from '../../utils/autoTone';
import { renderImageWithWebGL } from '../../utils/webglColorEngine';

interface HistogramWidgetProps {
  imageSrc: string | null;
  adjustments: Adjustments;
}

function buildAreaPath(bins: number[], w: number, h: number): string {
  if (bins.length === 0) return '';
  const step = w / (bins.length - 1);
  let d = `M 0 ${h}`;
  for (let i = 0; i < bins.length; i++) {
    const x = i * step;
    const y = h - bins[i] * (h - 4);
    d += ` L ${x.toFixed(1)} ${y.toFixed(1)}`;
  }
  d += ` L ${w} ${h} Z`;
  return d;
}

export const HistogramWidget: React.FC<HistogramWidgetProps> = ({
  imageSrc,
  adjustments,
}) => {
  const [hist, setHist] = useState<HistogramData | null>(null);

  useEffect(() => {
    if (!imageSrc) return;
    let cancelled = false;

    const timer = window.setTimeout(() => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        if (cancelled) return;
        const maxEdge = 160;
        const scale = Math.min(1, maxEdge / Math.max(1, img.naturalWidth, img.naturalHeight));
        const w = Math.max(24, Math.round(img.naturalWidth * scale));
        const h = Math.max(16, Math.round(img.naturalHeight * scale));

        const glCanvas = renderImageWithWebGL(img, w, h, adjustments);
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        const ctx = c.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(glCanvas ?? img, 0, 0, w, h);
        const rgba = ctx.getImageData(0, 0, w, h).data;
        if (!cancelled) {
          setHist(computeHistogramFromRgba(rgba));
        }
      };
      img.src = imageSrc;
    }, 120);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [imageSrc, adjustments]);

  const W = 240;
  const H = 64;

  return (
    <div className="p-2.5 rounded-xl bg-[#11131a] border border-white/10">
      <div className="flex items-center justify-between text-[10px] text-slate-400 mb-1.5">
        <span className="font-medium text-slate-300">Biểu đồ sáng (Histogram RGB)</span>
        <span className="text-[9.5px] text-slate-500">Tối ← → Sáng</span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-14 overflow-hidden rounded">
        {/* Vạch chia 1/4 */}
        {[1, 2, 3].map((i) => (
          <line
            key={i}
            x1={(W / 4) * i}
            y1={0}
            x2={(W / 4) * i}
            y2={H}
            stroke="rgba(255,255,255,0.06)"
            strokeWidth="1"
          />
        ))}
        {hist && (
          <>
            <path d={buildAreaPath(hist.r, W, H)} fill="rgba(239, 68, 68, 0.35)" />
            <path d={buildAreaPath(hist.g, W, H)} fill="rgba(34, 197, 94, 0.35)" />
            <path d={buildAreaPath(hist.b, W, H)} fill="rgba(59, 130, 246, 0.35)" />
            <path
              d={buildAreaPath(hist.luma, W, H)}
              fill="rgba(255, 255, 255, 0.14)"
              stroke="rgba(255, 255, 255, 0.55)"
              strokeWidth="1"
            />
          </>
        )}
      </svg>
    </div>
  );
};
