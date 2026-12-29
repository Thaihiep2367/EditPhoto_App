import React, { useState } from 'react';
import { ClipboardCheck, Copy, Wand2 } from 'lucide-react';
import { HSL_COLOR_LIST } from '../../constants/presets';
import { useEditorStore } from '../../store/useEditorStore';
import { CurveChannel, HslColorKey } from '../../types/editor';
import { analyzeImagePixels, computeAutoToneFromRgba } from '../../utils/autoTone';
import { HistogramWidget } from './HistogramWidget';
import { SliderRow } from './SliderRow';
import { ToneCurveEditor } from './ToneCurveEditor';

type AdjustSubTab = 'basic' | 'hsl' | 'curve';

export const AdjustPanel: React.FC = () => {
  const [subTab, setSubTab] = useState<AdjustSubTab>('basic');
  const [selectedColor, setSelectedColor] = useState<HslColorKey>('orange');
  const [curveChannel, setCurveChannel] = useState<CurveChannel>('rgb');
  const [copiedFlash, setCopiedFlash] = useState(false);
  const [autoNotice, setAutoNotice] = useState<string | null>(null);

  const {
    imageSrc,
    layers,
    adjustments,
    copiedAdjustments,
    setAdjustment,
    applyAdjustmentsBatch,
    setHslChannel,
    resetHsl,
    setCurvePoints,
    resetCurve,
    copyAdjustments,
    pasteAdjustments,
    commitHistory,
    resetAdjustments,
  } = useEditorStore();

  const baseLayer = layers.find((l) => l.type === 'image');
  const currentSource = baseLayer?.customSrc ?? imageSrc;

  const handleAutoTone = async () => {
    if (!currentSource) return;
    const rgba = await analyzeImagePixels(currentSource);
    if (!rgba) return;
    const res = computeAutoToneFromRgba(rgba);
    applyAdjustmentsBatch({ ...adjustments, ...res.patch });
    setAutoNotice(res.summary);
    window.setTimeout(() => setAutoNotice(null), 4000);
  };

  const handleCopy = () => {
    copyAdjustments();
    setCopiedFlash(true);
    window.setTimeout(() => setCopiedFlash(false), 1500);
  };

  const currentHsl = adjustments.hsl[selectedColor];
  const activeColorMeta = HSL_COLOR_LIST.find((c) => c.key === selectedColor)!;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-sm font-semibold text-white">Chỉnh màu chuyên sâu</h2>
          <p className="text-[11px] text-slate-400">
            Nhấn vào số để đặt lại từng thông số
          </p>
        </div>
        <button
          onClick={resetAdjustments}
          className="text-xs text-indigo-400 hover:text-indigo-300 font-medium cursor-pointer"
        >
          Đặt lại
        </button>
      </div>

      {/* Biểu đồ Histogram RGB realtime */}
      <HistogramWidget imageSrc={currentSource} adjustments={adjustments} />

      {/* Nút Auto Cân bằng thật 1 chạm */}
      <button
        onClick={handleAutoTone}
        className="w-full py-2 px-3 rounded-xl bg-gradient-to-r from-indigo-500 to-sky-500 hover:from-indigo-400 hover:to-sky-400 text-white text-xs font-semibold flex items-center justify-center gap-1.5 shadow-md shadow-indigo-500/20 transition cursor-pointer"
      >
        <Wand2 className="w-3.5 h-3.5" />
        <span>Auto Cân bằng sáng & màu (1 chạm)</span>
      </button>

      {autoNotice && (
        <div className="px-2.5 py-1.5 rounded-lg bg-indigo-500/15 border border-indigo-400/30 text-[10.5px] text-indigo-200">
          {autoNotice}
        </div>
      )}

      {/* Chép / Dán thông số màu giữa các ảnh */}
      <div className="grid grid-cols-2 gap-1.5">
        <button
          onClick={handleCopy}
          className="py-1.5 px-2.5 rounded-lg bg-[#1e212b] hover:bg-white/10 border border-white/10 text-[11px] font-medium text-slate-200 flex items-center justify-center gap-1.5 transition cursor-pointer"
        >
          <Copy className="w-3.5 h-3.5 text-indigo-400" />
          <span>{copiedFlash ? 'Đã chép màu!' : 'Chép thông số'}</span>
        </button>
        <button
          onClick={pasteAdjustments}
          disabled={!copiedAdjustments}
          className="py-1.5 px-2.5 rounded-lg bg-[#1e212b] hover:bg-white/10 border border-white/10 text-[11px] font-medium text-slate-200 flex items-center justify-center gap-1.5 transition cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed"
        >
          <ClipboardCheck className="w-3.5 h-3.5 text-emerald-400" />
          <span>Dán thông số</span>
        </button>
      </div>

      {/* 3 Tab con: Cơ bản / HSL 8 màu / Đường cong */}
      <div className="grid grid-cols-3 gap-1 bg-[#12141c] p-1 rounded-xl border border-white/8">
        {[
          { id: 'basic' as const, label: 'Cơ bản' },
          { id: 'hsl' as const, label: 'HSL 8 màu' },
          { id: 'curve' as const, label: 'Đường cong' },
        ].map((t) => (
          <button
            key={t.id}
            onClick={() => setSubTab(t.id)}
            className={`py-1.5 rounded-lg text-[11px] font-medium transition cursor-pointer ${
              subTab === t.id
                ? 'bg-indigo-500/25 text-indigo-200 ring-1 ring-indigo-400/50'
                : 'text-slate-400 hover:text-slate-200 hover:bg-white/5'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* TAB 1: CƠ BẢN (LIGHT + COLOR + PRESENCE + EFFECTS) */}
      {subTab === 'basic' && (
        <div className="space-y-4">
          <div className="space-y-3.5">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Ánh sáng (Light)
            </div>
            <SliderRow
              label="Phơi sáng (Exposure)"
              value={adjustments.exposure}
              min={-100}
              max={100}
              onCommit={commitHistory}
              onChange={(v) => setAdjustment('exposure', v)}
            />
            <SliderRow
              label="Tương phản (Contrast)"
              value={adjustments.contrast}
              min={-100}
              max={100}
              onCommit={commitHistory}
              onChange={(v) => setAdjustment('contrast', v)}
            />
            <SliderRow
              label="Vùng sáng (Highlights)"
              value={adjustments.highlights}
              min={-100}
              max={100}
              onCommit={commitHistory}
              onChange={(v) => setAdjustment('highlights', v)}
            />
            <SliderRow
              label="Vùng tối (Shadows)"
              value={adjustments.shadows}
              min={-100}
              max={100}
              onCommit={commitHistory}
              onChange={(v) => setAdjustment('shadows', v)}
            />
            <SliderRow
              label="Điểm trắng (Whites)"
              value={adjustments.whites}
              min={-100}
              max={100}
              onCommit={commitHistory}
              onChange={(v) => setAdjustment('whites', v)}
            />
            <SliderRow
              label="Điểm đen (Blacks)"
              value={adjustments.blacks}
              min={-100}
              max={100}
              onCommit={commitHistory}
              onChange={(v) => setAdjustment('blacks', v)}
            />
            <SliderRow
              label="Độ sáng tổng"
              value={adjustments.brightness}
              min={-100}
              max={100}
              onCommit={commitHistory}
              onChange={(v) => setAdjustment('brightness', v)}
            />
          </div>

          <div className="border-t border-white/8 pt-4 space-y-3.5">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Màu sắc & Độ trong
            </div>
            <SliderRow
              label="Nhiệt độ màu (Lạnh / Ấm)"
              value={adjustments.temperature}
              min={-100}
              max={100}
              onCommit={commitHistory}
              onChange={(v) => setAdjustment('temperature', v)}
            />
            <SliderRow
              label="Sắc thái Tint (Xanh / Hồng)"
              value={adjustments.tint}
              min={-100}
              max={100}
              onCommit={commitHistory}
              onChange={(v) => setAdjustment('tint', v)}
            />
            <SliderRow
              label="Độ bão hòa (Saturation)"
              value={adjustments.saturation}
              min={-100}
              max={100}
              onCommit={commitHistory}
              onChange={(v) => setAdjustment('saturation', v)}
            />
            <SliderRow
              label="Độ rõ nét (Clarity)"
              value={adjustments.clarity}
              min={-100}
              max={100}
              onCommit={commitHistory}
              onChange={(v) => setAdjustment('clarity', v)}
            />
            <SliderRow
              label="Khử sương mù (Dehaze)"
              value={adjustments.dehaze}
              min={-100}
              max={100}
              onCommit={commitHistory}
              onChange={(v) => setAdjustment('dehaze', v)}
            />
            <SliderRow
              label="Xoay tông màu (Hue)"
              value={adjustments.hue}
              min={-180}
              max={180}
              unit="°"
              onCommit={commitHistory}
              onChange={(v) => setAdjustment('hue', v)}
            />
          </div>

          <div className="border-t border-white/8 pt-4 space-y-3.5">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Chất phim & Hiệu ứng
            </div>
            <SliderRow
              label="Độ mờ đen (Fade / Matte)"
              value={adjustments.fade}
              min={0}
              max={100}
              unit="%"
              onCommit={commitHistory}
              onChange={(v) => setAdjustment('fade', v)}
            />
            <SliderRow
              label="Hạt phim nhựa (Grain)"
              value={adjustments.grain}
              min={0}
              max={100}
              unit="%"
              onCommit={commitHistory}
              onChange={(v) => setAdjustment('grain', v)}
            />
            <SliderRow
              label="Tối 4 góc (Vignette)"
              value={adjustments.vignette}
              min={0}
              max={100}
              unit="%"
              onCommit={commitHistory}
              onChange={(v) => setAdjustment('vignette', v)}
            />
            <SliderRow
              label="Làm mờ (Blur)"
              value={adjustments.blur}
              min={0}
              max={20}
              step={0.5}
              unit="px"
              onCommit={commitHistory}
              onChange={(v) => setAdjustment('blur', v)}
            />
            <SliderRow
              label="Màu cổ điển (Sepia)"
              value={adjustments.sepia}
              min={0}
              max={100}
              unit="%"
              onCommit={commitHistory}
              onChange={(v) => setAdjustment('sepia', v)}
            />
            <SliderRow
              label="Đen trắng"
              value={adjustments.grayscale}
              min={0}
              max={100}
              unit="%"
              onCommit={commitHistory}
              onChange={(v) => setAdjustment('grayscale', v)}
            />
          </div>
        </div>
      )}

      {/* TAB 2: HSL 8 MÀU */}
      {subTab === 'hsl' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-xs text-slate-300 font-medium">
              Chọn dải màu cần chỉnh
            </span>
            <button
              onClick={resetHsl}
              className="text-[11px] text-indigo-400 hover:text-indigo-300 cursor-pointer"
            >
              Đặt lại HSL
            </button>
          </div>

          <div className="grid grid-cols-4 gap-2">
            {HSL_COLOR_LIST.map((c) => {
              const ch = adjustments.hsl[c.key];
              const isModified = ch.hue !== 0 || ch.saturation !== 0 || ch.luminance !== 0;
              const isSelected = selectedColor === c.key;
              return (
                <button
                  key={c.key}
                  onClick={() => setSelectedColor(c.key)}
                  className={`relative py-2 px-1 rounded-xl border flex flex-col items-center gap-1.5 transition cursor-pointer ${
                    isSelected
                      ? 'bg-indigo-500/20 border-indigo-400 text-white'
                      : 'bg-[#1e212b] border-white/10 text-slate-300 hover:border-white/25'
                  }`}
                >
                  <span
                    className="w-5 h-5 rounded-full border border-white/30 shadow"
                    style={{ backgroundColor: c.dot }}
                  />
                  <span className="text-[10px] font-medium leading-none">{c.label}</span>
                  {isModified && (
                    <span className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-indigo-400" />
                  )}
                </button>
              );
            })}
          </div>

          <div className="p-3.5 rounded-xl bg-[#1e212b] border border-white/10 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span
                  className="w-3 h-3 rounded-full"
                  style={{ backgroundColor: activeColorMeta.dot }}
                />
                <span className="text-xs font-semibold text-white">
                  Màu {activeColorMeta.label}
                </span>
              </div>
              <button
                onClick={() => {
                  commitHistory();
                  setHslChannel(selectedColor, { hue: 0, saturation: 0, luminance: 0 });
                }}
                className="text-[11px] text-slate-400 hover:text-white cursor-pointer"
              >
                Đặt lại màu này
              </button>
            </div>

            <SliderRow
              label="Sắc độ (Hue)"
              value={currentHsl.hue}
              min={-100}
              max={100}
              onCommit={commitHistory}
              onChange={(v) => setHslChannel(selectedColor, { hue: v })}
            />
            <SliderRow
              label="Độ bão hòa (Saturation)"
              value={currentHsl.saturation}
              min={-100}
              max={100}
              onCommit={commitHistory}
              onChange={(v) => setHslChannel(selectedColor, { saturation: v })}
            />
            <SliderRow
              label="Độ sáng màu (Luminance)"
              value={currentHsl.luminance}
              min={-100}
              max={100}
              onCommit={commitHistory}
              onChange={(v) => setHslChannel(selectedColor, { luminance: v })}
            />
          </div>

          <p className="text-[11px] text-slate-400 leading-relaxed">
            Mẹo: Chỉnh màu <strong className="text-slate-200">Cam</strong> để làm sáng/mịn da người; giảm bão hòa màu <strong className="text-slate-200">Xanh lá</strong> để ảnh cây cối trầm ấm kiểu phim.
          </p>
        </div>
      )}

      {/* TAB 3: TONE CURVE */}
      {subTab === 'curve' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-xs text-slate-300 font-medium">
              Đường cong sắc độ (Tone Curve)
            </span>
            <button
              onClick={() => resetCurve(curveChannel)}
              className="text-[11px] text-indigo-400 hover:text-indigo-300 cursor-pointer"
            >
              Đặt lại kênh
            </button>
          </div>

          {/* Chọn kênh RGB / R / G / B */}
          <div className="grid grid-cols-4 gap-1.5">
            {(
              [
                { id: 'rgb', label: 'RGB', dot: '#e2e8f0' },
                { id: 'r', label: 'Đỏ', dot: '#f87171' },
                { id: 'g', label: 'Lục', dot: '#4ade80' },
                { id: 'b', label: 'Lam', dot: '#60a5fa' },
              ] as const
            ).map((ch) => (
              <button
                key={ch.id}
                onClick={() => setCurveChannel(ch.id)}
                className={`py-1.5 px-2 rounded-lg border text-[11px] font-medium flex items-center justify-center gap-1.5 transition cursor-pointer ${
                  curveChannel === ch.id
                    ? 'bg-indigo-500/20 border-indigo-400 text-white'
                    : 'bg-[#1e212b] border-white/10 text-slate-300 hover:bg-white/10'
                }`}
              >
                <span
                  className="w-2 h-2 rounded-full"
                  style={{ backgroundColor: ch.dot }}
                />
                <span>{ch.label}</span>
              </button>
            ))}
          </div>

          <ToneCurveEditor
            channel={curveChannel}
            points={adjustments.curves[curveChannel]}
            onCommit={commitHistory}
            onChange={(pts) => setCurvePoints(curveChannel, pts)}
          />

          {/* Mẫu đường cong nhanh */}
          <div className="space-y-1.5">
            <div className="text-[11px] text-slate-400 font-medium">Mẫu nhanh:</div>
            <div className="grid grid-cols-3 gap-1.5">
              <button
                onClick={() => resetCurve(curveChannel)}
                className="py-1.5 px-2 rounded-lg bg-[#1e212b] hover:bg-white/10 border border-white/10 text-[11px] text-slate-200 cursor-pointer"
              >
                Thẳng
              </button>
              <button
                onClick={() => {
                  commitHistory();
                  setCurvePoints(curveChannel, [
                    { x: 0, y: 0 },
                    { x: 64, y: 50 },
                    { x: 192, y: 206 },
                    { x: 255, y: 255 },
                  ]);
                }}
                className="py-1.5 px-2 rounded-lg bg-[#1e212b] hover:bg-white/10 border border-white/10 text-[11px] text-slate-200 cursor-pointer"
              >
                Chữ S nét
              </button>
              <button
                onClick={() => {
                  commitHistory();
                  setCurvePoints(curveChannel, [
                    { x: 0, y: 26 },
                    { x: 68, y: 62 },
                    { x: 192, y: 198 },
                    { x: 255, y: 244 },
                  ]);
                }}
                className="py-1.5 px-2 rounded-lg bg-[#1e212b] hover:bg-white/10 border border-white/10 text-[11px] text-slate-200 cursor-pointer"
              >
                Phim Matte
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
