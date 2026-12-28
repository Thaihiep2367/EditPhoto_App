import React, { useEffect, useRef, useState } from 'react';
import { MoveHorizontal, Maximize2, Minus, Plus } from 'lucide-react';
import { useEditorStore } from '../store/useEditorStore';
import { BrushStroke, CropRect, MaskStroke, Point } from '../types/editor';
import { InpaintStroke } from '../utils/aiTools';
import { renderComposition } from '../utils/canvasEngine';
import { stageToScenePoint } from '../utils/transformMath';

interface CanvasWorkspaceProps {
  sourceImage: HTMLImageElement | null;
}

type CropHandle = 'move' | 'nw' | 'ne' | 'sw' | 'se';

export const CanvasWorkspace: React.FC<CanvasWorkspaceProps> = ({ sourceImage }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const originalCanvasRef = useRef<HTMLCanvasElement>(null);
  const [draggingSplit, setDraggingSplit] = useState(false);

  const {
    activeTool,
    adjustments,
    transform,
    layers,
    activeLayerId,
    brushSettings,
    maskBrushSettings,
    aiSubMode,
    inpaintBrushSize,
    inpaintStrokes,
    zoom,
    isComparing,
    compareSplit,
    faceMaskVersion,
    setZoom,
    setCompareSplit,
    setCrop,
    addStroke,
    addMaskStroke,
    addInpaintStroke,
    updateTextLayer,
    updateShapeLayer,
    updateOverlayLayer,
    commitHistory,
  } = useEditorStore();

  const [draftStroke, setDraftStroke] = useState<BrushStroke | null>(null);
  const [draftMaskStroke, setDraftMaskStroke] = useState<MaskStroke | null>(null);
  const [draftInpaintStroke, setDraftInpaintStroke] = useState<InpaintStroke | null>(null);
  const [draggingTarget, setDraggingTarget] = useState<{
    id: string;
    type: 'text' | 'shape' | 'overlay';
  } | null>(null);
  const [cropDrag, setCropDrag] = useState<{
    handle: CropHandle;
    startClientX: number;
    startClientY: number;
    startCrop: CropRect;
    rectW: number;
    rectH: number;
  } | null>(null);
  const [canvasCssSize, setCanvasCssSize] = useState({ width: 0, height: 0 });
  const [overlayTick, setOverlayTick] = useState(0);

  const activeLayer = layers.find((l) => l.id === activeLayerId);

  // Render lại canvas tối ưu 2 mức: bản xem trước nhanh 960px khi kéo liên tục, nâng nét 1800px khi dừng tay
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !sourceImage) return;

    let layersToRender = layers;

    if (draftStroke) {
      layersToRender = [
        ...layers,
        {
          id: '__draft__',
          name: 'draft',
          type: 'drawing' as const,
          visible: true,
          opacity: 100,
          blendMode: 'source-over' as const,
          locked: false,
          strokes: [draftStroke],
        },
      ];
    } else if (draftMaskStroke && activeLayer) {
      layersToRender = layers.map((l) => {
        if (l.id !== activeLayer.id) return l;
        const existing = l.mask ?? { enabled: true, inverted: false, strokes: [] };
        return {
          ...l,
          mask: {
            ...existing,
            enabled: true,
            strokes: [...existing.strokes, draftMaskStroke],
          },
        };
      });
    }

    const inpaintList =
      activeTool === 'ai' && aiSubMode === 'inpaint'
        ? draftInpaintStroke
          ? [...inpaintStrokes, draftInpaintStroke]
          : inpaintStrokes
        : undefined;

    const doRender = (maxDimension: number) => {
      renderComposition(
        canvas,
        sourceImage,
        { adjustments, transform, layers: layersToRender },
        {
          showOriginal: false,
          ignoreCrop: activeTool === 'crop',
          maxDimension,
          onOverlayLoaded: () => setOverlayTick((t) => t + 1),
          inpaintStrokes: inpaintList,
        }
      );

      if (isComparing && originalCanvasRef.current) {
        renderComposition(
          originalCanvasRef.current,
          sourceImage,
          { adjustments, transform, layers: layersToRender },
          {
            showOriginal: true,
            ignoreCrop: activeTool === 'crop',
            maxDimension,
          }
        );
      }
      setCanvasCssSize({ width: canvas.width, height: canvas.height });
    };

    const rafId = window.requestAnimationFrame(() => doRender(960));
    const hiResTimer = window.setTimeout(() => doRender(1800), 140);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(hiResTimer);
    };
  }, [
    sourceImage,
    adjustments,
    transform,
    layers,
    isComparing,
    activeTool,
    aiSubMode,
    inpaintStrokes,
    draftStroke,
    draftMaskStroke,
    draftInpaintStroke,
    activeLayer,
    overlayTick,
    faceMaskVersion,
  ]);

  // Kéo thanh chia so sánh Trước/Sau
  useEffect(() => {
    if (!draggingSplit) return;
    const onMove = (e: PointerEvent) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      if (rect.width === 0) return;
      const pct = ((e.clientX - rect.left) / rect.width) * 100;
      setCompareSplit(pct);
    };
    const onUp = () => setDraggingSplit(false);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, [draggingSplit, setCompareSplit]);

  // Xử lý kéo khung cắt bằng chuột
  useEffect(() => {
    if (!cropDrag) return;

    const onMove = (e: PointerEvent) => {
      const dx = (e.clientX - cropDrag.startClientX) / cropDrag.rectW;
      const dy = (e.clientY - cropDrag.startClientY) / cropDrag.rectH;
      const s = cropDrag.startCrop;
      const minSize = 0.08;
      let next: CropRect = { ...s };

      if (cropDrag.handle === 'move') {
        next.x = Math.min(1 - s.width, Math.max(0, s.x + dx));
        next.y = Math.min(1 - s.height, Math.max(0, s.y + dy));
      } else {
        let left = s.x;
        let top = s.y;
        let right = s.x + s.width;
        let bottom = s.y + s.height;

        if (cropDrag.handle === 'nw' || cropDrag.handle === 'sw') {
          left = Math.min(right - minSize, Math.max(0, s.x + dx));
        }
        if (cropDrag.handle === 'ne' || cropDrag.handle === 'se') {
          right = Math.max(left + minSize, Math.min(1, s.x + s.width + dx));
        }
        if (cropDrag.handle === 'nw' || cropDrag.handle === 'ne') {
          top = Math.min(bottom - minSize, Math.max(0, s.y + dy));
        }
        if (cropDrag.handle === 'sw' || cropDrag.handle === 'se') {
          bottom = Math.max(top + minSize, Math.min(1, s.y + s.height + dy));
        }

        next = {
          x: left,
          y: top,
          width: right - left,
          height: bottom - top,
        };
      }

      setCrop(next);
    };

    const onUp = () => {
      setCropDrag(null);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, [cropDrag, setCrop]);

  const startCropDrag = (handle: CropHandle, e: React.PointerEvent) => {
    e.stopPropagation();
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;

    commitHistory();
    setCropDrag({
      handle,
      startClientX: e.clientX,
      startClientY: e.clientY,
      startCrop: { ...transform.crop },
      rectW: rect.width,
      rectH: rect.height,
    });
  };

  // Quy đổi tọa độ chuột sang hệ chuẩn hóa 0..1 của ảnh (trước crop)
  const getNormalizedPoint = (e: React.PointerEvent<HTMLCanvasElement>): Point | null => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return null;

    const rx = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    const ry = Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height));

    const stagePt: Point =
      activeTool === 'crop'
        ? { x: rx, y: ry }
        : {
            x: transform.crop.x + rx * transform.crop.width,
            y: transform.crop.y + ry * transform.crop.height,
          };

    return stageToScenePoint(stagePt, transform);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!sourceImage) return;
    const pt = getNormalizedPoint(e);
    if (!pt) return;

    // 1. Công cụ Vẽ & Tẩy
    if (activeTool === 'brush') {
      e.currentTarget.setPointerCapture(e.pointerId);
      setDraftStroke({
        id: `stroke-${Date.now()}`,
        points: [pt],
        color: brushSettings.color,
        size: brushSettings.size,
        opacity: brushSettings.opacity / 100,
        isEraser: brushSettings.isEraser,
      });
      return;
    }

    // 2. Công cụ Mặt nạ lớp (Layer Mask)
    if (activeTool === 'mask' && activeLayer && !activeLayer.locked) {
      e.currentTarget.setPointerCapture(e.pointerId);
      setDraftMaskStroke({
        id: `mask-${Date.now()}`,
        points: [pt],
        size: maskBrushSettings.size,
        softness: maskBrushSettings.softness,
        mode: maskBrushSettings.mode,
      });
      return;
    }

    // 2b. Công cụ tô vùng Xóa vật thể (AI Inpainting)
    if (activeTool === 'ai' && aiSubMode === 'inpaint') {
      e.currentTarget.setPointerCapture(e.pointerId);
      setDraftInpaintStroke({
        id: `inpaint-${Date.now()}`,
        points: [pt],
        size: inpaintBrushSize,
      });
      return;
    }

    // 3. Kéo di chuyển Chữ / Hình khối / Ảnh chèn thêm
    if (
      activeLayer &&
      !activeLayer.locked &&
      activeTool !== 'crop' &&
      (activeLayer.type === 'text' ||
        activeLayer.type === 'shape' ||
        activeLayer.type === 'overlay')
    ) {
      e.currentTarget.setPointerCapture(e.pointerId);
      commitHistory();
      setDraggingTarget({ id: activeLayer.id, type: activeLayer.type });
      if (activeLayer.type === 'text') updateTextLayer(activeLayer.id, { x: pt.x, y: pt.y });
      if (activeLayer.type === 'shape') updateShapeLayer(activeLayer.id, { x: pt.x, y: pt.y });
      if (activeLayer.type === 'overlay') updateOverlayLayer(activeLayer.id, { x: pt.x, y: pt.y });
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const pt = getNormalizedPoint(e);
    if (!pt) return;

    if (draftStroke) {
      setDraftStroke((prev) =>
        prev ? { ...prev, points: [...prev.points, pt] } : null
      );
      return;
    }

    if (draftMaskStroke) {
      setDraftMaskStroke((prev) =>
        prev ? { ...prev, points: [...prev.points, pt] } : null
      );
      return;
    }

    if (draftInpaintStroke) {
      setDraftInpaintStroke((prev) =>
        prev ? { ...prev, points: [...prev.points, pt] } : null
      );
      return;
    }

    if (draggingTarget) {
      if (draggingTarget.type === 'text') {
        updateTextLayer(draggingTarget.id, { x: pt.x, y: pt.y });
      } else if (draggingTarget.type === 'shape') {
        updateShapeLayer(draggingTarget.id, { x: pt.x, y: pt.y });
      } else if (draggingTarget.type === 'overlay') {
        updateOverlayLayer(draggingTarget.id, { x: pt.x, y: pt.y });
      }
    }
  };

  const handlePointerUp = () => {
    if (draftStroke) {
      addStroke(draftStroke);
      setDraftStroke(null);
    }
    if (draftMaskStroke && activeLayer) {
      addMaskStroke(activeLayer.id, draftMaskStroke);
      setDraftMaskStroke(null);
    }
    if (draftInpaintStroke) {
      addInpaintStroke(draftInpaintStroke);
      setDraftInpaintStroke(null);
    }
    if (draggingTarget) {
      setDraggingTarget(null);
    }
  };

  const handleWheel = (e: React.WheelEvent) => {
    if (e.ctrlKey || e.metaKey) {
      e.preventDefault();
      const delta = e.deltaY < 0 ? 0.1 : -0.1;
      setZoom(Number((zoom + delta).toFixed(2)));
    }
  };

  const canDragActiveLayer =
    activeLayer &&
    !activeLayer.locked &&
    activeTool !== 'crop' &&
    activeTool !== 'brush' &&
    activeTool !== 'mask' &&
    (activeLayer.type === 'text' ||
      activeLayer.type === 'shape' ||
      activeLayer.type === 'overlay');

  const cursorClass =
    activeTool === 'brush' ||
    activeTool === 'mask' ||
    (activeTool === 'ai' && aiSubMode === 'inpaint')
      ? 'cursor-crosshair'
      : canDragActiveLayer
        ? 'cursor-move'
        : 'cursor-default';

  const hintText = (() => {
    if (activeTool === 'brush') {
      return `Kéo chuột trực tiếp lên ảnh để ${brushSettings.isEraser ? 'tẩy nét vẽ' : 'vẽ tự do'}`;
    }
    if (activeTool === 'ai' && aiSubMode === 'inpaint') {
      return 'Tô đỏ lên vật thể cần xóa trên ảnh, sau đó nhấn "Xóa vùng đã tô" ở bảng bên phải';
    }
    if (activeTool === 'mask') {
      return activeLayer?.locked
        ? 'Lớp này đang bị khóa — Hãy mở khóa trong mục Lớp ảnh để tô mặt nạ'
        : `Đang tô mặt nạ cho "${activeLayer?.name}" — ${
            maskBrushSettings.mode === 'hide' ? 'Tô để ẨN vùng chọn' : 'Tô để HIỆN lại vùng đã ẩn'
          }`;
    }
    if (activeTool === 'crop') {
      return 'Kéo 4 góc hoặc kéo giữa khung để cắt ảnh trực tiếp';
    }
    if (canDragActiveLayer) {
      return `Nhấn và kéo trên ảnh để di chuyển "${activeLayer.name}"`;
    }
    return null;
  })();

  return (
    <main
      onWheel={handleWheel}
      className="relative flex-1 min-h-0 bg-[#0e1015] overflow-auto flex items-center justify-center p-3 md:p-6 select-none"
    >
      {isComparing && (
        <div className="absolute top-2.5 left-1/2 -translate-x-1/2 z-30 px-3 py-1 rounded-full bg-amber-500/95 text-slate-950 text-[11px] font-bold shadow-lg whitespace-nowrap pointer-events-none">
          Kéo thanh chia giữa để so sánh Ảnh gốc / Đã chỉnh
        </div>
      )}

      {hintText && !isComparing && (
        <div className="absolute top-2.5 left-1/2 -translate-x-1/2 z-20 max-w-[92%] truncate px-3 py-1 rounded-full bg-[#171921]/92 border border-white/10 text-[11px] text-slate-200 pointer-events-none shadow-md">
          {hintText}
        </div>
      )}

      {/* Khung ảnh trung tâm */}
      <div
        className="relative inline-block shadow-2xl shadow-black/60 checkerboard-bg rounded-sm transition-transform duration-75"
        style={{
          transform: `scale(${zoom})`,
          transformOrigin: 'center center',
        }}
      >
        <canvas
          ref={canvasRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          className={`block max-w-[calc(100vw-24px)] max-h-[calc(100dvh-210px)] md:max-w-[calc(100vw-440px)] md:max-h-[calc(100vh-140px)] w-auto h-auto touch-none ${cursorClass}`}
        />

        {/* Lớp phủ So sánh Trước / Sau (Split Slider) */}
        {isComparing && (
          <div className="absolute inset-0 overflow-hidden select-none">
            <canvas
              ref={originalCanvasRef}
              style={{
                clipPath: `inset(0 ${100 - compareSplit}% 0 0)`,
              }}
              className="absolute inset-0 w-full h-full pointer-events-none"
            />
            <span className="absolute top-2 left-2 px-2 py-0.5 rounded bg-black/65 text-[10px] font-semibold text-white pointer-events-none">
              Ảnh gốc
            </span>
            <span className="absolute top-2 right-2 px-2 py-0.5 rounded bg-indigo-600/85 text-[10px] font-semibold text-white pointer-events-none">
              Đã chỉnh
            </span>

            {/* Đường chia & tay cầm kéo */}
            <div
              onPointerDown={(e) => {
                e.stopPropagation();
                setDraggingSplit(true);
              }}
              style={{ left: `${compareSplit}%` }}
              className="absolute top-0 bottom-0 -translate-x-1/2 w-8 flex items-center justify-center cursor-ew-resize touch-none z-20"
            >
              <div className="w-0.5 h-full bg-white shadow-[0_0_8px_rgba(0,0,0,0.8)]" />
              <div className="absolute w-8 h-8 rounded-full bg-white text-slate-900 shadow-lg border-2 border-indigo-500 flex items-center justify-center">
                <MoveHorizontal className="w-4 h-4" />
              </div>
            </div>
          </div>
        )}

        {/* Lớp phủ khung cắt tương tác trực tiếp */}
        {activeTool === 'crop' && canvasCssSize.width > 0 && (
          <div className="absolute inset-0 overflow-hidden">
            <div
              onPointerDown={(e) => startCropDrag('move', e)}
              className="absolute border-2 border-indigo-400 shadow-[0_0_0_9999px_rgba(0,0,0,0.58)] cursor-move"
              style={{
                left: `${transform.crop.x * 100}%`,
                top: `${transform.crop.y * 100}%`,
                width: `${transform.crop.width * 100}%`,
                height: `${transform.crop.height * 100}%`,
              }}
            >
              {/* Lưới 1/3 */}
              <div className="absolute inset-0 grid grid-cols-3 grid-rows-3 pointer-events-none">
                <div className="border-r border-b border-white/25" />
                <div className="border-r border-b border-white/25" />
                <div className="border-b border-white/25" />
                <div className="border-r border-b border-white/25" />
                <div className="border-r border-b border-white/25" />
                <div className="border-b border-white/25" />
                <div className="border-r border-white/25" />
                <div className="border-r border-white/25" />
                <div />
              </div>

              {/* 4 tay cầm kéo góc (to hơn trên điện thoại để dễ chạm) */}
              <div
                onPointerDown={(e) => startCropDrag('nw', e)}
                className="absolute -top-2.5 -left-2.5 w-5 h-5 md:w-4 md:h-4 md:-top-2 md:-left-2 rounded-full bg-white border-2 border-indigo-500 shadow cursor-nwse-resize touch-none"
              />
              <div
                onPointerDown={(e) => startCropDrag('ne', e)}
                className="absolute -top-2.5 -right-2.5 w-5 h-5 md:w-4 md:h-4 md:-top-2 md:-right-2 rounded-full bg-white border-2 border-indigo-500 shadow cursor-nesw-resize touch-none"
              />
              <div
                onPointerDown={(e) => startCropDrag('sw', e)}
                className="absolute -bottom-2.5 -left-2.5 w-5 h-5 md:w-4 md:h-4 md:-bottom-2 md:-left-2 rounded-full bg-white border-2 border-indigo-500 shadow cursor-nesw-resize touch-none"
              />
              <div
                onPointerDown={(e) => startCropDrag('se', e)}
                className="absolute -bottom-2.5 -right-2.5 w-5 h-5 md:w-4 md:h-4 md:-bottom-2 md:-right-2 rounded-full bg-white border-2 border-indigo-500 shadow cursor-nwse-resize touch-none"
              />
            </div>
          </div>
        )}
      </div>

      {/* Thanh điều khiển thu phóng */}
      <div className="absolute bottom-2.5 right-2.5 md:bottom-4 md:left-1/2 md:right-auto md:-translate-x-1/2 z-20 flex items-center gap-0.5 md:gap-1 bg-[#171921]/92 backdrop-blur border border-white/10 rounded-xl px-1.5 py-1 md:px-2 shadow-xl">
        <button
          onClick={() => setZoom(Number((zoom - 0.15).toFixed(2)))}
          title="Thu nhỏ"
          className="p-1.5 rounded-lg text-slate-300 hover:bg-white/10 hover:text-white transition cursor-pointer"
        >
          <Minus className="w-3.5 h-3.5" />
        </button>
        <span className="text-[11px] md:text-xs font-medium text-slate-200 w-10 md:w-12 text-center tabular-nums">
          {Math.round(zoom * 100)}%
        </span>
        <button
          onClick={() => setZoom(Number((zoom + 0.15).toFixed(2)))}
          title="Phóng to"
          className="p-1.5 rounded-lg text-slate-300 hover:bg-white/10 hover:text-white transition cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
        </button>
        <div className="hidden md:block w-px h-4 bg-white/10 mx-0.5" />
        <button
          onClick={() => setZoom(1)}
          title="Vừa màn hình (100%)"
          className="hidden md:flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-medium text-slate-300 hover:bg-white/10 hover:text-white transition cursor-pointer"
        >
          <Maximize2 className="w-3 h-3" />
          <span>Vừa khung</span>
        </button>
      </div>
    </main>
  );
};
