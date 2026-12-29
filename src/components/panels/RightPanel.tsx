import React, { lazy, Suspense, useRef } from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Bold,
  ChevronDown,
  Circle,
  Copy,
  Eclipse,
  Eraser,
  Eye,
  EyeOff,
  FlipHorizontal2,
  FlipVertical2,
  Image as ImageIcon,
  ImagePlus,
  Italic,
  Lock,
  Minus,
  Paintbrush,
  Plus,
  RefreshCw,
  RotateCcw,
  RotateCw,
  Shapes,
  Square,
  Star,
  Trash2,
  Type,
  Unlock,
} from 'lucide-react';
import {
  BLEND_MODE_OPTIONS,
  COLOR_SWATCHES,
  CROP_RATIOS,
  FONT_OPTIONS,
} from '../../constants/presets';
import { useEditorStore } from '../../store/useEditorStore';
import { BlendMode, ShapeKind } from '../../types/editor';
import { AdjustPanel } from './AdjustPanel';
import { SliderRow } from './SliderRow';

const AiPanel = lazy(() => import('./AiPanel').then((m) => ({ default: m.AiPanel })));
const AiPromptPanel = lazy(() =>
  import('./AiPromptPanel').then((m) => ({ default: m.AiPromptPanel }))
);
const BeautyPanel = lazy(() =>
  import('./BeautyPanel').then((m) => ({ default: m.BeautyPanel }))
);
const FiltersPanel = lazy(() =>
  import('./FiltersPanel').then((m) => ({ default: m.FiltersPanel }))
);
const FramePanel = lazy(() =>
  import('./FramePanel').then((m) => ({ default: m.FramePanel }))
);

interface RightPanelProps {
  mobileOpen?: boolean;
  onCloseMobile?: () => void;
}

export const RightPanel: React.FC<RightPanelProps> = ({
  mobileOpen = false,
  onCloseMobile,
}) => {
  const overlayInputRef = useRef<HTMLInputElement>(null);

  const {
    activeTool,
    naturalWidth,
    naturalHeight,
    transform,
    layers,
    activeLayerId,
    brushSettings,
    maskBrushSettings,
    setActiveTool,
    commitHistory,
    rotate90,
    setFineRotation,
    flip,
    setCrop,
    resetCrop,
    updateBrushSettings,
    updateMaskBrushSettings,
    enableLayerMask,
    toggleMaskEnabled,
    invertLayerMask,
    clearLayerMask,
    removeLayerMask,
    setActiveLayerId,
    addDrawingLayer,
    addTextLayer,
    addShapeLayer,
    addOverlayImageLayer,
    duplicateLayer,
    updateLayer,
    updateTextLayer,
    updateShapeLayer,
    updateOverlayLayer,
    deleteLayer,
    moveLayer,
  } = useEditorStore();

  const activeLayer = layers.find((l) => l.id === activeLayerId);

  const applyAspectRatio = (ratio: number | null) => {
    if (!ratio) {
      setCrop({ x: 0, y: 0, width: 1, height: 1 }, true);
      return;
    }
    const isRotated90 = Math.abs(transform.rotation % 180) === 90;
    const imgW = isRotated90 ? naturalHeight : naturalWidth;
    const imgH = isRotated90 ? naturalWidth : naturalHeight;
    if (!imgW || !imgH) return;

    const currentRatio = imgW / imgH;
    let w = 1;
    let h = 1;
    if (currentRatio > ratio) {
      w = ratio / currentRatio;
    } else {
      h = currentRatio / ratio;
    }
    setCrop(
      {
        x: (1 - w) / 2,
        y: (1 - h) / 2,
        width: w,
        height: h,
      },
      true
    );
  };

  const handleOverlayFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== 'string') return;
      const src = reader.result;
      const img = new Image();
      img.onload = () => {
        const ratio = img.naturalHeight > 0 ? img.naturalWidth / img.naturalHeight : 1;
        addOverlayImageLayer(src, file.name, ratio);
      };
      img.src = src;
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const shapeButtons: { kind: ShapeKind; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { kind: 'rect', label: 'Chữ nhật', icon: Square },
    { kind: 'circle', label: 'Hình tròn', icon: Circle },
    { kind: 'arrow', label: 'Mũi tên', icon: ArrowRight },
    { kind: 'line', label: 'Đường thẳng', icon: Minus },
    { kind: 'star', label: 'Ngôi sao', icon: Star },
  ];

  return (
    <aside
      className={`${
        mobileOpen ? 'flex' : 'hidden'
      } md:flex order-2 md:order-none w-full md:w-72 lg:w-80 max-h-[46dvh] md:max-h-none shrink-0 bg-[#171921] border-t md:border-t-0 md:border-l border-white/12 rounded-t-2xl md:rounded-none flex-col overflow-hidden select-none shadow-[0_-8px_30px_rgba(0,0,0,0.45)] md:shadow-none z-20`}
    >
      {/* Thanh thu gọn nhanh chỉ hiện trên Điện thoại */}
      <div className="flex md:hidden items-center justify-between px-4 py-2 border-b border-white/8 bg-[#1b1e28]">
        <div className="w-10" />
        <div className="w-10 h-1 rounded-full bg-white/20" />
        <button
          type="button"
          onClick={onCloseMobile}
          className="flex items-center gap-1 text-[11px] font-medium text-slate-300 hover:text-white px-2 py-0.5 rounded-lg bg-white/8 cursor-pointer"
        >
          <span>Thu gọn</span>
          <ChevronDown className="w-3.5 h-3.5" />
        </button>
      </div>

      <input
        ref={overlayInputRef}
        type="file"
        accept="image/*"
        onChange={handleOverlayFile}
        className="hidden"
      />

      <div className="flex-1 overflow-y-auto p-3.5 md:p-4 space-y-4 md:space-y-5">
        {/* 1. CHỈNH MÀU CHUYÊN SÂU (CƠ BẢN / HSL 8 MÀU / TONE CURVE) */}
        {activeTool === 'adjust' && <AdjustPanel />}

        {/* 2. BỘ LỌC MÀU LIGHTROOM & LUT 3D */}
        {activeTool === 'filters' && (
          <Suspense fallback={<div className="text-xs text-slate-400 py-4 text-center">Đang tải bộ lọc...</div>}>
            <FiltersPanel />
          </Suspense>
        )}

        {/* 2b. LÀM ĐẸP CHÂN DUNG (AUTO + TINH CHỈNH) */}
        {activeTool === 'beauty' && (
          <Suspense fallback={<div className="text-xs text-slate-400 py-4 text-center">Đang tải công cụ làm đẹp...</div>}>
            <BeautyPanel />
          </Suspense>
        )}

        {/* 2c. AI CHỈNH ẢNH BẰNG CÂU LỆNH QUA API KEY */}
        {activeTool === 'prompt' && (
          <Suspense fallback={<div className="text-xs text-slate-400 py-4 text-center">Đang tải AI Lệnh...</div>}>
            <AiPromptPanel />
          </Suspense>
        )}

        {/* 2d. KHUNG VIỀN FILM / POLAROID & WATERMARK */}
        {activeTool === 'frame' && (
          <Suspense fallback={<div className="text-xs text-slate-400 py-4 text-center">Đang tải khung ảnh...</div>}>
            <FramePanel />
          </Suspense>
        )}

        {/* 3. CẮT & XOAY */}
        {activeTool === 'crop' && (
          <>
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-sm font-semibold text-white">Cắt & Xoay ảnh</h2>
                <p className="text-[11px] text-slate-400">
                  Kéo 4 góc ngay trên ảnh hoặc chọn tỷ lệ sẵn
                </p>
              </div>
              <button
                onClick={resetCrop}
                className="text-xs text-indigo-400 hover:text-indigo-300 font-medium cursor-pointer"
              >
                Đặt lại
              </button>
            </div>

            <div className="space-y-2.5">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Xoay & Lật nhanh
              </div>
              <div className="grid grid-cols-4 gap-2">
                <button
                  onClick={() => rotate90('ccw')}
                  title="Xoay trái 90°"
                  className="py-2 rounded-xl bg-[#1e212b] hover:bg-white/10 border border-white/10 flex flex-col items-center gap-1 text-[10px] text-slate-200 transition cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>Trái 90°</span>
                </button>
                <button
                  onClick={() => rotate90('cw')}
                  title="Xoay phải 90°"
                  className="py-2 rounded-xl bg-[#1e212b] hover:bg-white/10 border border-white/10 flex flex-col items-center gap-1 text-[10px] text-slate-200 transition cursor-pointer"
                >
                  <RotateCw className="w-4 h-4" />
                  <span>Phải 90°</span>
                </button>
                <button
                  onClick={() => flip('x')}
                  title="Lật ngang"
                  className={`py-2 rounded-xl border flex flex-col items-center gap-1 text-[10px] transition cursor-pointer ${
                    transform.flipX
                      ? 'bg-indigo-500/20 border-indigo-400 text-indigo-200'
                      : 'bg-[#1e212b] hover:bg-white/10 border-white/10 text-slate-200'
                  }`}
                >
                  <FlipHorizontal2 className="w-4 h-4" />
                  <span>Lật ngang</span>
                </button>
                <button
                  onClick={() => flip('y')}
                  title="Lật dọc"
                  className={`py-2 rounded-xl border flex flex-col items-center gap-1 text-[10px] transition cursor-pointer ${
                    transform.flipY
                      ? 'bg-indigo-500/20 border-indigo-400 text-indigo-200'
                      : 'bg-[#1e212b] hover:bg-white/10 border-white/10 text-slate-200'
                  }`}
                >
                  <FlipVertical2 className="w-4 h-4" />
                  <span>Lật dọc</span>
                </button>
              </div>
            </div>

            <SliderRow
              label="Xoay nghiêng tinh chỉnh"
              value={transform.fineRotation}
              min={-45}
              max={45}
              unit="°"
              onCommit={commitHistory}
              onChange={(v) => setFineRotation(v)}
            />

            <div className="border-t border-white/8 pt-4 space-y-2.5">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Tỷ lệ khung cắt
              </div>
              <div className="grid grid-cols-3 gap-2">
                {CROP_RATIOS.map((item) => (
                  <button
                    key={item.id}
                    onClick={() => applyAspectRatio(item.ratio)}
                    className="py-2 px-2 rounded-lg bg-[#1e212b] hover:bg-indigo-500/20 hover:border-indigo-400/50 border border-white/10 text-[11px] font-medium text-slate-200 transition cursor-pointer"
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="border-t border-white/8 pt-4 space-y-3.5">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Tinh chỉnh số liệu vùng cắt (%)
              </div>
              <SliderRow
                label="Chiều rộng vùng cắt"
                value={Math.round(transform.crop.width * 100)}
                min={10}
                max={100}
                defaultValue={100}
                unit="%"
                onCommit={commitHistory}
                onChange={(v) => {
                  const width = v / 100;
                  const x = Math.min(transform.crop.x, 1 - width);
                  setCrop({ ...transform.crop, x, width });
                }}
              />
              <SliderRow
                label="Chiều cao vùng cắt"
                value={Math.round(transform.crop.height * 100)}
                min={10}
                max={100}
                defaultValue={100}
                unit="%"
                onCommit={commitHistory}
                onChange={(v) => {
                  const height = v / 100;
                  const y = Math.min(transform.crop.y, 1 - height);
                  setCrop({ ...transform.crop, y, height });
                }}
              />
            </div>
          </>
        )}

        {/* 4. VẼ & TẨY */}
        {activeTool === 'brush' && (
          <>
            <div>
              <h2 className="text-sm font-semibold text-white">Cọ vẽ & Cục tẩy</h2>
              <p className="text-[11px] text-slate-400 mt-0.5">
                Nét vẽ được lưu vào lớp riêng, không làm hỏng ảnh gốc
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => updateBrushSettings({ isEraser: false })}
                className={`py-2.5 rounded-xl border flex items-center justify-center gap-2 text-xs font-medium transition cursor-pointer ${
                  !brushSettings.isEraser
                    ? 'bg-indigo-500/20 border-indigo-400 text-indigo-200'
                    : 'bg-[#1e212b] border-white/10 text-slate-300 hover:bg-white/10'
                }`}
              >
                <Paintbrush className="w-4 h-4" />
                <span>Cọ vẽ</span>
              </button>
              <button
                onClick={() => updateBrushSettings({ isEraser: true })}
                className={`py-2.5 rounded-xl border flex items-center justify-center gap-2 text-xs font-medium transition cursor-pointer ${
                  brushSettings.isEraser
                    ? 'bg-rose-500/20 border-rose-400 text-rose-200'
                    : 'bg-[#1e212b] border-white/10 text-slate-300 hover:bg-white/10'
                }`}
              >
                <Eraser className="w-4 h-4" />
                <span>Cục tẩy</span>
              </button>
            </div>

            <SliderRow
              label="Kích thước nét"
              value={brushSettings.size}
              min={2}
              max={120}
              defaultValue={16}
              unit="px"
              onChange={(v) => updateBrushSettings({ size: v })}
            />

            {!brushSettings.isEraser && (
              <>
                <SliderRow
                  label="Độ đậm nét"
                  value={brushSettings.opacity}
                  min={10}
                  max={100}
                  defaultValue={100}
                  unit="%"
                  onChange={(v) => updateBrushSettings({ opacity: v })}
                />

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-slate-300 font-medium">Màu cọ</span>
                    <input
                      type="color"
                      value={brushSettings.color}
                      onChange={(e) => updateBrushSettings({ color: e.target.value })}
                      className="w-7 h-7 rounded cursor-pointer bg-transparent border-0"
                    />
                  </div>
                  <div className="grid grid-cols-5 gap-2">
                    {COLOR_SWATCHES.map((hex) => (
                      <button
                        key={hex}
                        onClick={() => updateBrushSettings({ color: hex })}
                        className={`h-7 rounded-lg border transition cursor-pointer ${
                          brushSettings.color.toLowerCase() === hex
                            ? 'border-white scale-105 ring-2 ring-indigo-400'
                            : 'border-white/15 hover:scale-105'
                        }`}
                        style={{ backgroundColor: hex }}
                      />
                    ))}
                  </div>
                </div>
              </>
            )}

            <button
              onClick={addDrawingLayer}
              className="w-full py-2 rounded-xl bg-white/8 hover:bg-white/14 text-xs font-medium text-slate-200 flex items-center justify-center gap-1.5 transition cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Tạo thêm lớp vẽ mới</span>
            </button>
          </>
        )}

        {/* 5. HÌNH KHỐI (SHAPES) */}
        {activeTool === 'shapes' && (
          <>
            <div>
              <h2 className="text-sm font-semibold text-white">Thêm hình khối</h2>
              <p className="text-[11px] text-slate-400 mt-0.5">
                Chọn hình để chèn, sau đó kéo trực tiếp trên ảnh để di chuyển
              </p>
            </div>

            <div className="grid grid-cols-3 gap-2">
              {shapeButtons.map((s) => {
                const Icon = s.icon;
                return (
                  <button
                    key={s.kind}
                    onClick={() => addShapeLayer(s.kind)}
                    className="py-2.5 px-2 rounded-xl bg-[#1e212b] hover:bg-indigo-500/20 hover:border-indigo-400/60 border border-white/10 flex flex-col items-center gap-1.5 text-[11px] font-medium text-slate-200 transition cursor-pointer"
                  >
                    <Icon className="w-4 h-4 text-indigo-400" />
                    <span>{s.label}</span>
                  </button>
                );
              })}
            </div>

            {activeLayer?.type === 'shape' && activeLayer.shapeData ? (
              <div className="space-y-4 border-t border-white/8 pt-4">
                <div className="text-xs font-semibold text-white">
                  Tùy chỉnh: {activeLayer.name}
                </div>

                <SliderRow
                  label="Chiều rộng"
                  value={Math.round(activeLayer.shapeData.width * 100)}
                  min={5}
                  max={100}
                  defaultValue={24}
                  unit="%"
                  onCommit={commitHistory}
                  onChange={(v) => updateShapeLayer(activeLayer.id, { width: v / 100 })}
                />

                {activeLayer.shapeData.kind !== 'line' &&
                  activeLayer.shapeData.kind !== 'arrow' && (
                    <SliderRow
                      label="Chiều cao"
                      value={Math.round(activeLayer.shapeData.height * 100)}
                      min={5}
                      max={100}
                      defaultValue={24}
                      unit="%"
                      onCommit={commitHistory}
                      onChange={(v) =>
                        updateShapeLayer(activeLayer.id, { height: v / 100 })
                      }
                    />
                  )}

                <SliderRow
                  label="Góc xoay"
                  value={activeLayer.shapeData.rotation}
                  min={-180}
                  max={180}
                  defaultValue={0}
                  unit="°"
                  onCommit={commitHistory}
                  onChange={(v) => updateShapeLayer(activeLayer.id, { rotation: v })}
                />

                {activeLayer.shapeData.kind === 'rect' && (
                  <SliderRow
                    label="Bo tròn góc"
                    value={activeLayer.shapeData.cornerRadius}
                    min={0}
                    max={120}
                    defaultValue={16}
                    unit="px"
                    onCommit={commitHistory}
                    onChange={(v) =>
                      updateShapeLayer(activeLayer.id, { cornerRadius: v })
                    }
                  />
                )}

                <SliderRow
                  label="Độ dày viền"
                  value={activeLayer.shapeData.strokeWidth}
                  min={0}
                  max={36}
                  defaultValue={4}
                  unit="px"
                  onCommit={commitHistory}
                  onChange={(v) =>
                    updateShapeLayer(activeLayer.id, { strokeWidth: v })
                  }
                />

                {activeLayer.shapeData.kind !== 'line' &&
                  activeLayer.shapeData.kind !== 'arrow' && (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs text-slate-300 font-medium">Màu nền hình</span>
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() =>
                              updateShapeLayer(
                                activeLayer.id,
                                { fillColor: 'transparent' },
                                true
                              )
                            }
                            className={`text-[10px] px-2 py-0.5 rounded border cursor-pointer ${
                              activeLayer.shapeData.fillColor === 'transparent'
                                ? 'bg-indigo-500/20 border-indigo-400 text-indigo-200'
                                : 'bg-[#1e212b] border-white/10 text-slate-400'
                            }`}
                          >
                            Không màu
                          </button>
                          <input
                            type="color"
                            value={
                              activeLayer.shapeData.fillColor === 'transparent'
                                ? '#6366f1'
                                : activeLayer.shapeData.fillColor
                            }
                            onChange={(e) =>
                              updateShapeLayer(activeLayer.id, {
                                fillColor: e.target.value,
                              })
                            }
                            className="w-6 h-6 rounded cursor-pointer bg-transparent border-0"
                          />
                        </div>
                      </div>
                      <div className="grid grid-cols-5 gap-1.5">
                        {COLOR_SWATCHES.map((hex) => (
                          <button
                            key={hex}
                            onClick={() =>
                              updateShapeLayer(activeLayer.id, { fillColor: hex }, true)
                            }
                            className="h-6 rounded-md border border-white/15 cursor-pointer"
                            style={{ backgroundColor: hex }}
                          />
                        ))}
                      </div>
                    </div>
                  )}

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-slate-300 font-medium">Màu viền</span>
                    <input
                      type="color"
                      value={activeLayer.shapeData.strokeColor}
                      onChange={(e) =>
                        updateShapeLayer(activeLayer.id, {
                          strokeColor: e.target.value,
                        })
                      }
                      className="w-6 h-6 rounded cursor-pointer bg-transparent border-0"
                    />
                  </div>
                  <div className="grid grid-cols-5 gap-1.5">
                    {COLOR_SWATCHES.map((hex) => (
                      <button
                        key={hex}
                        onClick={() =>
                          updateShapeLayer(activeLayer.id, { strokeColor: hex }, true)
                        }
                        className="h-6 rounded-md border border-white/15 cursor-pointer"
                        style={{ backgroundColor: hex }}
                      />
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              <div className="p-4 rounded-xl bg-[#1e212b] border border-white/8 text-center text-xs text-slate-400">
                Chọn một hình ở trên để chèn lên ảnh, hoặc chọn lớp hình khối trong mục{' '}
                <strong className="text-slate-200">Lớp ảnh</strong> để chỉnh sửa.
              </div>
            )}
          </>
        )}

        {/* 6. THÊM CHỮ */}
        {activeTool === 'text' && (
          <>
            <div>
              <h2 className="text-sm font-semibold text-white">Chèn chữ lên ảnh</h2>
              <p className="text-[11px] text-slate-400">
                Kéo chuột trực tiếp trên ảnh để đổi vị trí chữ
              </p>
            </div>

            <button
              onClick={() => addTextLayer('Chữ mới')}
              className="w-full py-2.5 rounded-xl bg-indigo-500 hover:bg-indigo-400 text-white text-xs font-semibold flex items-center justify-center gap-1.5 shadow-md shadow-indigo-500/20 transition cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Thêm lớp chữ mới</span>
            </button>

            {activeLayer?.type === 'text' && activeLayer.textData ? (
              <div className="space-y-4 border-t border-white/8 pt-4">
                <div className="space-y-1.5">
                  <label className="text-xs text-slate-300 font-medium">
                    Nội dung văn bản
                  </label>
                  <textarea
                    rows={3}
                    value={activeLayer.textData.text}
                    onFocus={commitHistory}
                    onChange={(e) =>
                      updateTextLayer(activeLayer.id, { text: e.target.value })
                    }
                    placeholder="Nhập nội dung chữ..."
                    className="w-full rounded-xl bg-[#1e212b] border border-white/12 px-3 py-2 text-xs text-white focus:outline-none focus:border-indigo-400 resize-none"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs text-slate-300 font-medium">Kiểu chữ</label>
                  <select
                    value={activeLayer.textData.fontFamily}
                    onChange={(e) =>
                      updateTextLayer(
                        activeLayer.id,
                        { fontFamily: e.target.value },
                        true
                      )
                    }
                    className="w-full rounded-xl bg-[#1e212b] border border-white/12 px-3 py-2 text-xs text-white focus:outline-none focus:border-indigo-400"
                  >
                    {FONT_OPTIONS.map((f) => (
                      <option key={f.value} value={f.value}>
                        {f.label}
                      </option>
                    ))}
                  </select>
                </div>

                <SliderRow
                  label="Cỡ chữ"
                  value={activeLayer.textData.fontSize}
                  min={16}
                  max={180}
                  defaultValue={56}
                  unit="px"
                  onCommit={commitHistory}
                  onChange={(v) => updateTextLayer(activeLayer.id, { fontSize: v })}
                />

                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() =>
                      updateTextLayer(
                        activeLayer.id,
                        { bold: !activeLayer.textData!.bold },
                        true
                      )
                    }
                    title="Chữ đậm"
                    className={`p-2 rounded-lg border transition cursor-pointer ${
                      activeLayer.textData.bold
                        ? 'bg-indigo-500/20 border-indigo-400 text-indigo-200'
                        : 'bg-[#1e212b] border-white/10 text-slate-300'
                    }`}
                  >
                    <Bold className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() =>
                      updateTextLayer(
                        activeLayer.id,
                        { italic: !activeLayer.textData!.italic },
                        true
                      )
                    }
                    title="Chữ nghiêng"
                    className={`p-2 rounded-lg border transition cursor-pointer ${
                      activeLayer.textData.italic
                        ? 'bg-indigo-500/20 border-indigo-400 text-indigo-200'
                        : 'bg-[#1e212b] border-white/10 text-slate-300'
                    }`}
                  >
                    <Italic className="w-3.5 h-3.5" />
                  </button>
                  <div className="w-px h-5 bg-white/10 mx-0.5" />
                  {(['left', 'center', 'right'] as const).map((align) => {
                    const Icon =
                      align === 'left'
                        ? AlignLeft
                        : align === 'center'
                          ? AlignCenter
                          : AlignRight;
                    return (
                      <button
                        key={align}
                        onClick={() => updateTextLayer(activeLayer.id, { align }, true)}
                        className={`p-2 rounded-lg border transition cursor-pointer ${
                          activeLayer.textData!.align === align
                            ? 'bg-indigo-500/20 border-indigo-400 text-indigo-200'
                            : 'bg-[#1e212b] border-white/10 text-slate-300'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                      </button>
                    );
                  })}
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-slate-300 font-medium">Màu chữ</span>
                    <input
                      type="color"
                      value={activeLayer.textData.color}
                      onChange={(e) =>
                        updateTextLayer(activeLayer.id, { color: e.target.value })
                      }
                      className="w-7 h-7 rounded cursor-pointer bg-transparent border-0"
                    />
                  </div>
                  <div className="grid grid-cols-5 gap-2">
                    {COLOR_SWATCHES.map((hex) => (
                      <button
                        key={hex}
                        onClick={() =>
                          updateTextLayer(activeLayer.id, { color: hex }, true)
                        }
                        className={`h-6 rounded-md border cursor-pointer ${
                          activeLayer.textData!.color.toLowerCase() === hex
                            ? 'border-white ring-2 ring-indigo-400'
                            : 'border-white/15'
                        }`}
                        style={{ backgroundColor: hex }}
                      />
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <span className="text-xs text-slate-300 font-medium">Nền khung chữ</span>
                  <div className="grid grid-cols-4 gap-1.5">
                    {[
                      { label: 'Không', val: 'transparent' },
                      { label: 'Đen mờ', val: 'rgba(15,23,42,0.72)' },
                      { label: 'Trắng', val: 'rgba(255,255,255,0.9)' },
                      { label: 'Tím', val: 'rgba(99,102,241,0.85)' },
                    ].map((bg) => (
                      <button
                        key={bg.label}
                        onClick={() =>
                          updateTextLayer(
                            activeLayer.id,
                            { backgroundColor: bg.val },
                            true
                          )
                        }
                        className={`py-1.5 rounded-lg text-[11px] border cursor-pointer ${
                          activeLayer.textData!.backgroundColor === bg.val
                            ? 'bg-indigo-500/20 border-indigo-400 text-indigo-200'
                            : 'bg-[#1e212b] border-white/10 text-slate-300'
                        }`}
                      >
                        {bg.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              <div className="p-4 rounded-xl bg-[#1e212b] border border-white/8 text-center text-xs text-slate-400">
                Nhấn <strong className="text-slate-200">Thêm lớp chữ mới</strong> hoặc chọn một lớp chữ trong mục <strong className="text-slate-200">Lớp ảnh</strong> để chỉnh sửa.
              </div>
            )}
          </>
        )}

        {/* 7. MẶT NẠ LỚP (LAYER MASK) */}
        {activeTool === 'mask' && (
          <>
            <div>
              <h2 className="text-sm font-semibold text-white">Mặt nạ lớp (Layer Mask)</h2>
              <p className="text-[11px] text-slate-400 mt-0.5 leading-relaxed">
                Ẩn hoặc hiện lại từng vùng của lớp ảnh mà không xóa vĩnh viễn dữ liệu gốc.
              </p>
            </div>

            {/* Chọn nhanh lớp áp dụng mặt nạ */}
            <div className="space-y-1.5">
              <label className="text-xs text-slate-300 font-medium">
                Đang áp dụng cho lớp
              </label>
              <select
                value={activeLayerId}
                onChange={(e) => setActiveLayerId(e.target.value)}
                className="w-full rounded-xl bg-[#1e212b] border border-white/12 px-3 py-2 text-xs text-white focus:outline-none focus:border-indigo-400"
              >
                {[...layers].reverse().map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name} {l.mask?.enabled ? '• Đã bật mặt nạ' : ''}
                  </option>
                ))}
              </select>
            </div>

            {activeLayer && (
              <>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    onClick={() => updateMaskBrushSettings({ mode: 'hide' })}
                    className={`py-2.5 px-2 rounded-xl border flex flex-col items-center gap-1 text-xs font-medium transition cursor-pointer ${
                      maskBrushSettings.mode === 'hide'
                        ? 'bg-rose-500/20 border-rose-400 text-rose-200'
                        : 'bg-[#1e212b] border-white/10 text-slate-300 hover:bg-white/10'
                    }`}
                  >
                    <EyeOff className="w-4 h-4" />
                    <span>Ẩn vùng tô</span>
                  </button>
                  <button
                    onClick={() => updateMaskBrushSettings({ mode: 'reveal' })}
                    className={`py-2.5 px-2 rounded-xl border flex flex-col items-center gap-1 text-xs font-medium transition cursor-pointer ${
                      maskBrushSettings.mode === 'reveal'
                        ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                        : 'bg-[#1e212b] border-white/10 text-slate-300 hover:bg-white/10'
                    }`}
                  >
                    <Eye className="w-4 h-4" />
                    <span>Hiện lại vùng tô</span>
                  </button>
                </div>

                <SliderRow
                  label="Kích thước cọ mặt nạ"
                  value={maskBrushSettings.size}
                  min={8}
                  max={220}
                  defaultValue={48}
                  unit="px"
                  onChange={(v) => updateMaskBrushSettings({ size: v })}
                />

                <SliderRow
                  label="Độ mềm viền (Feather)"
                  value={maskBrushSettings.softness}
                  min={0}
                  max={100}
                  defaultValue={35}
                  unit="%"
                  onChange={(v) => updateMaskBrushSettings({ softness: v })}
                />

                <div className="border-t border-white/8 pt-4 space-y-2">
                  {!activeLayer.mask ? (
                    <button
                      onClick={() => enableLayerMask(activeLayer.id)}
                      className="w-full py-2.5 rounded-xl bg-indigo-500 hover:bg-indigo-400 text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Eclipse className="w-4 h-4" />
                      <span>Bật mặt nạ cho lớp này</span>
                    </button>
                  ) : (
                    <>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          onClick={() => invertLayerMask(activeLayer.id)}
                          className="py-2 px-2.5 rounded-xl bg-[#1e212b] hover:bg-white/10 border border-white/10 text-xs font-medium text-slate-200 flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <RefreshCw className="w-3.5 h-3.5" />
                          <span>Đảo ngược</span>
                        </button>
                        <button
                          onClick={() => toggleMaskEnabled(activeLayer.id)}
                          className={`py-2 px-2.5 rounded-xl border text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer ${
                            activeLayer.mask.enabled
                              ? 'bg-indigo-500/20 border-indigo-400 text-indigo-200'
                              : 'bg-[#1e212b] border-white/10 text-slate-400'
                          }`}
                        >
                          {activeLayer.mask.enabled ? 'Đang bật' : 'Đang tạm tắt'}
                        </button>
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <button
                          onClick={() => clearLayerMask(activeLayer.id)}
                          className="py-2 rounded-xl bg-white/6 hover:bg-white/12 text-xs text-slate-300 cursor-pointer"
                        >
                          Xóa nét tô
                        </button>
                        <button
                          onClick={() => removeLayerMask(activeLayer.id)}
                          className="py-2 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 text-xs text-rose-300 cursor-pointer"
                        >
                          Gỡ mặt nạ
                        </button>
                      </div>
                    </>
                  )}
                </div>
              </>
            )}
          </>
        )}

        {/* 8. QUẢN LÝ LỚP ẢNH (LAYERS) */}
        {activeTool === 'layers' && (
          <>
            <div>
              <h2 className="text-sm font-semibold text-white">Quản lý lớp ảnh</h2>
              <p className="text-[11px] text-slate-400">
                Lớp trên cùng hiển thị đè lên lớp dưới
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => overlayInputRef.current?.click()}
                className="py-2 rounded-xl bg-indigo-500/20 hover:bg-indigo-500/30 border border-indigo-400/40 text-xs font-semibold text-indigo-200 flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <ImagePlus className="w-3.5 h-3.5" />
                <span>+ Chèn ảnh</span>
              </button>
              <button
                onClick={() => addShapeLayer('rect')}
                className="py-2 rounded-xl bg-[#1e212b] hover:bg-white/10 border border-white/10 text-xs font-medium text-slate-200 flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Shapes className="w-3.5 h-3.5 text-amber-400" />
                <span>+ Hình khối</span>
              </button>
              <button
                onClick={addDrawingLayer}
                className="py-2 rounded-xl bg-[#1e212b] hover:bg-white/10 border border-white/10 text-xs font-medium text-slate-200 flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Paintbrush className="w-3.5 h-3.5 text-sky-400" />
                <span>+ Lớp vẽ</span>
              </button>
              <button
                onClick={() => addTextLayer()}
                className="py-2 rounded-xl bg-[#1e212b] hover:bg-white/10 border border-white/10 text-xs font-medium text-slate-200 flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Type className="w-3.5 h-3.5 text-emerald-400" />
                <span>+ Lớp chữ</span>
              </button>
            </div>

            {/* Thuộc tính lớp đang chọn */}
            {activeLayer && (
              <div className="p-3 rounded-xl bg-[#1e212b] border border-white/10 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <input
                    type="text"
                    value={activeLayer.name}
                    onChange={(e) =>
                      updateLayer(activeLayer.id, { name: e.target.value })
                    }
                    className="flex-1 min-w-0 bg-transparent text-xs font-semibold text-white border-b border-transparent focus:border-indigo-400 focus:outline-none pb-0.5"
                  />
                  <button
                    onClick={() => setActiveTool('mask')}
                    title="Mở công cụ Mặt nạ lớp cho lớp này"
                    className="shrink-0 px-2 py-1 rounded-lg bg-white/8 hover:bg-indigo-500/25 text-[10px] font-medium text-indigo-300 flex items-center gap-1 cursor-pointer"
                  >
                    <Eclipse className="w-3 h-3" />
                    <span>Mặt nạ</span>
                  </button>
                </div>

                <SliderRow
                  label="Độ mờ (Opacity)"
                  value={activeLayer.opacity}
                  min={0}
                  max={100}
                  defaultValue={100}
                  unit="%"
                  onCommit={commitHistory}
                  onChange={(v) => updateLayer(activeLayer.id, { opacity: v })}
                />

                {activeLayer.type === 'overlay' && activeLayer.overlayData && (
                  <>
                    <SliderRow
                      label="Kích thước ảnh chèn"
                      value={Math.round(activeLayer.overlayData.scale * 100)}
                      min={5}
                      max={150}
                      defaultValue={38}
                      unit="%"
                      onCommit={commitHistory}
                      onChange={(v) =>
                        updateOverlayLayer(activeLayer.id, { scale: v / 100 })
                      }
                    />
                    <SliderRow
                      label="Góc xoay ảnh chèn"
                      value={activeLayer.overlayData.rotation}
                      min={-180}
                      max={180}
                      defaultValue={0}
                      unit="°"
                      onCommit={commitHistory}
                      onChange={(v) =>
                        updateOverlayLayer(activeLayer.id, { rotation: v })
                      }
                    />
                  </>
                )}

                <div className="space-y-1">
                  <label className="text-[11px] text-slate-400 font-medium">
                    Chế độ hòa trộn (Blend Mode)
                  </label>
                  <select
                    value={activeLayer.blendMode}
                    onChange={(e) =>
                      updateLayer(
                        activeLayer.id,
                        { blendMode: e.target.value as BlendMode },
                        true
                      )
                    }
                    className="w-full rounded-lg bg-[#14161d] border border-white/12 px-2.5 py-1.5 text-xs text-slate-100 focus:outline-none focus:border-indigo-400"
                  >
                    {BLEND_MODE_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}

            {/* Danh sách các lớp */}
            <div className="space-y-1.5">
              {[...layers].reverse().map((layer, revIdx) => {
                const isSelected = layer.id === activeLayerId;
                const Icon =
                  layer.type === 'image' || layer.type === 'overlay'
                    ? ImageIcon
                    : layer.type === 'drawing'
                      ? Paintbrush
                      : layer.type === 'shape'
                        ? Shapes
                        : Type;
                return (
                  <div
                    key={layer.id}
                    onClick={() => setActiveLayerId(layer.id)}
                    className={`flex items-center gap-1.5 p-2 rounded-xl border transition cursor-pointer ${
                      isSelected
                        ? 'bg-indigo-500/15 border-indigo-400/70'
                        : 'bg-[#1e212b] border-white/8 hover:border-white/20'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        updateLayer(layer.id, { visible: !layer.visible }, true);
                      }}
                      title={layer.visible ? 'Ẩn lớp này' : 'Hiện lớp này'}
                      className="p-1 rounded hover:bg-white/10 text-slate-300 cursor-pointer"
                    >
                      {layer.visible ? (
                        <Eye className="w-3.5 h-3.5" />
                      ) : (
                        <EyeOff className="w-3.5 h-3.5 text-slate-500" />
                      )}
                    </button>

                    <Icon className="w-3.5 h-3.5 text-indigo-300 shrink-0" />

                    <div className="flex-1 min-w-0">
                      <div className="text-xs font-medium text-white truncate flex items-center gap-1">
                        <span className="truncate">{layer.name}</span>
                        {layer.mask?.enabled && (
                          <span
                            title="Lớp này đang dùng Mặt nạ"
                            className="shrink-0 w-2 h-2 rounded-full bg-emerald-400"
                          />
                        )}
                      </div>
                      <div className="text-[10px] text-slate-400">
                        Độ mờ {layer.opacity}%
                      </div>
                    </div>

                    <div className="flex items-center gap-0.5">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          updateLayer(layer.id, { locked: !layer.locked }, true);
                        }}
                        title={layer.locked ? 'Mở khóa lớp' : 'Khóa lớp'}
                        className={`p-1 rounded hover:bg-white/10 cursor-pointer ${
                          layer.locked ? 'text-amber-400' : 'text-slate-500 hover:text-slate-200'
                        }`}
                      >
                        {layer.locked ? (
                          <Lock className="w-3 h-3" />
                        ) : (
                          <Unlock className="w-3 h-3" />
                        )}
                      </button>

                      {layer.type !== 'image' && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            duplicateLayer(layer.id);
                          }}
                          title="Nhân bản lớp"
                          className="p-1 rounded text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer"
                        >
                          <Copy className="w-3 h-3" />
                        </button>
                      )}

                      <button
                        type="button"
                        disabled={revIdx === 0}
                        onClick={(e) => {
                          e.stopPropagation();
                          moveLayer(layer.id, 'up');
                        }}
                        title="Đưa lên trên"
                        className="p-1 rounded text-slate-400 hover:text-white hover:bg-white/10 disabled:opacity-25 cursor-pointer disabled:cursor-not-allowed"
                      >
                        <ArrowUp className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        disabled={revIdx === layers.length - 1}
                        onClick={(e) => {
                          e.stopPropagation();
                          moveLayer(layer.id, 'down');
                        }}
                        title="Đưa xuống dưới"
                        className="p-1 rounded text-slate-400 hover:text-white hover:bg-white/10 disabled:opacity-25 cursor-pointer disabled:cursor-not-allowed"
                      >
                        <ArrowDown className="w-3 h-3" />
                      </button>
                      {layer.type !== 'image' && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            deleteLayer(layer.id);
                          }}
                          title="Xóa lớp"
                          className="p-1 rounded text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}

        {/* 9. CÔNG CỤ AI (GIAI ĐOẠN 3) */}
        {activeTool === 'ai' && (
          <Suspense fallback={<div className="text-xs text-slate-400 py-4 text-center">Đang tải công cụ AI...</div>}>
            <AiPanel />
          </Suspense>
        )}
      </div>
    </aside>
  );
};
