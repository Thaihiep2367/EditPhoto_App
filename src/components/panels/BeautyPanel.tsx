import React, { useCallback, useEffect, useState } from 'react';
import { Loader2, RefreshCw, RotateCcw, ScanFace, Sparkles, Wand2 } from 'lucide-react';
import { BEAUTY_AUTO_PRESETS, LIP_COLOR_SWATCHES } from '../../constants/presets';
import { useEditorStore } from '../../store/useEditorStore';
import { detectFaceMask, getCachedFaceMask } from '../../utils/faceLandmarker';
import { SliderRow } from './SliderRow';

export const BeautyPanel: React.FC = () => {
  const {
    imageSrc,
    layers,
    adjustments,
    setBeauty,
    resetBeauty,
    commitHistory,
    bumpFaceMaskVersion,
  } = useEditorStore();
  const [activeAutoId, setActiveAutoId] = useState<string | null>(null);
  const [scanning, setScanning] = useState(false);
  const [faceCount, setFaceCount] = useState<number | null>(null);
  const [scanError, setScanError] = useState(false);

  const baseLayer = layers.find((l) => l.type === 'image');
  const currentWorkingSrc = baseLayer?.customSrc ?? imageSrc;

  const runFaceScan = useCallback(
    async (force = false) => {
      if (!currentWorkingSrc) return;
      if (!force) {
        const cached = getCachedFaceMask(currentWorkingSrc);
        if (cached) {
          setFaceCount(cached.faceCount);
          return;
        }
      }
      setScanning(true);
      setScanError(false);
      try {
        const res = await detectFaceMask(currentWorkingSrc, force);
        setFaceCount(res.faceCount);
        bumpFaceMaskVersion();
      } catch (err) {
        console.warn('MediaPipe face detection fallback:', err);
        setScanError(true);
        setFaceCount(0);
      } finally {
        setScanning(false);
      }
    },
    [currentWorkingSrc, bumpFaceMaskVersion]
  );

  useEffect(() => {
    runFaceScan(false);
  }, [runFaceScan]);

  const b = adjustments.beauty;
  const hasAnyBeauty =
    b.skinSmooth > 0 ||
    b.skinBrighten > 0 ||
    b.skinRosy > 0 ||
    b.eyeWhiten > 0 ||
    b.blemishSoft > 0 ||
    b.lipTint > 0;

  const applyAutoPreset = (presetId: string) => {
    const preset = BEAUTY_AUTO_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    setActiveAutoId(presetId);
    setBeauty(preset.values, true);
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-sm font-semibold text-white">Làm đẹp chân dung</h2>
          <p className="text-[11px] text-slate-400">
            Nhận diện khuôn mặt MediaPipe 468 điểm mốc
          </p>
        </div>
        {hasAnyBeauty && (
          <button
            onClick={() => {
              setActiveAutoId(null);
              resetBeauty();
            }}
            className="text-xs text-indigo-400 hover:text-indigo-300 font-medium flex items-center gap-1 cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Đặt lại</span>
          </button>
        )}
      </div>

      {/* Trạng thái nhận diện khuôn mặt MediaPipe */}
      <div className="px-3 py-2 rounded-xl bg-[#1e212b] border border-white/10 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0 text-[11px]">
          {scanning ? (
            <>
              <Loader2 className="w-3.5 h-3.5 text-indigo-400 animate-spin shrink-0" />
              <span className="text-indigo-200 truncate">Đang quét khuôn mặt...</span>
            </>
          ) : faceCount && faceCount > 0 ? (
            <>
              <ScanFace className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <span className="text-emerald-200 truncate">
                Đã nhận diện {faceCount} khuôn mặt
              </span>
            </>
          ) : (
            <>
              <ScanFace className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <span className="text-slate-300 truncate">
                {scanError
                  ? 'Đang dùng chế độ nhận da tự động'
                  : 'Không thấy khuôn mặt · dùng chế độ tông da'}
              </span>
            </>
          )}
        </div>
        <button
          type="button"
          disabled={scanning}
          onClick={() => runFaceScan(true)}
          title="Quét lại khuôn mặt"
          className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer disabled:opacity-40 shrink-0"
        >
          <RefreshCw className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Nút Auto Làm đẹp 1 chạm nổi bật */}
      <button
        onClick={() => applyAutoPreset('natural')}
        className="w-full py-2.5 px-3 rounded-xl bg-gradient-to-r from-pink-500 via-rose-500 to-indigo-500 hover:from-pink-400 hover:to-indigo-400 text-white text-xs font-semibold flex items-center justify-center gap-2 shadow-md shadow-rose-500/20 transition cursor-pointer"
      >
        <Wand2 className="w-4 h-4" />
        <span>Tự động làm đẹp (Auto 1 chạm)</span>
      </button>

      {/* 3 phong cách Auto chọn nhanh */}
      <div className="grid grid-cols-3 gap-1.5">
        {BEAUTY_AUTO_PRESETS.map((preset) => {
          const selected = activeAutoId === preset.id;
          return (
            <button
              key={preset.id}
              onClick={() => applyAutoPreset(preset.id)}
              title={preset.description}
              className={`p-2 rounded-xl border text-center transition cursor-pointer ${
                selected
                  ? 'bg-pink-500/20 border-pink-400 text-white ring-1 ring-pink-400/40'
                  : 'bg-[#1e212b] border-white/10 text-slate-300 hover:border-white/25'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5 text-pink-300 mx-auto mb-1" />
              <div className="text-[10.5px] font-semibold leading-tight">
                {preset.name.replace('Auto ', '')}
              </div>
            </button>
          );
        })}
      </div>

      {/* Tinh chỉnh chi tiết từng thông số */}
      <div className="border-t border-white/8 pt-4 space-y-4">
        <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
          Tinh chỉnh chi tiết
        </div>

        <SliderRow
          label="Mịn da (chỉ trên da mặt)"
          value={b.skinSmooth}
          min={0}
          max={100}
          unit="%"
          onCommit={commitHistory}
          onChange={(v) => {
            setActiveAutoId(null);
            setBeauty({ skinSmooth: v });
          }}
        />

        <SliderRow
          label="Làm sáng & đều màu da"
          value={b.skinBrighten}
          min={0}
          max={100}
          unit="%"
          onCommit={commitHistory}
          onChange={(v) => {
            setActiveAutoId(null);
            setBeauty({ skinBrighten: v });
          }}
        />

        <SliderRow
          label="Da hồng hào tự nhiên"
          value={b.skinRosy}
          min={0}
          max={100}
          unit="%"
          onCommit={commitHistory}
          onChange={(v) => {
            setActiveAutoId(null);
            setBeauty({ skinRosy: v });
          }}
        />

        <SliderRow
          label="Giảm quầng thâm & vùng tối da"
          value={b.blemishSoft}
          min={0}
          max={100}
          unit="%"
          onCommit={commitHistory}
          onChange={(v) => {
            setActiveAutoId(null);
            setBeauty({ blemishSoft: v });
          }}
        />

        <SliderRow
          label="Sáng mắt & Trắng răng"
          value={b.eyeWhiten}
          min={0}
          max={100}
          unit="%"
          onCommit={commitHistory}
          onChange={(v) => {
            setActiveAutoId(null);
            setBeauty({ eyeWhiten: v });
          }}
        />

        {/* Son môi tự nhiên (Lip Tint - cần MediaPipe nhận diện được mặt) */}
        <div className="pt-2 border-t border-white/8 space-y-2.5">
          <SliderRow
            label="Son môi tự nhiên (Lip Tint)"
            value={b.lipTint}
            min={0}
            max={100}
            unit="%"
            onCommit={commitHistory}
            onChange={(v) => {
              setActiveAutoId(null);
              setBeauty({ lipTint: v });
            }}
          />
          <div className="flex items-center gap-2">
            {LIP_COLOR_SWATCHES.map((swatch) => (
              <button
                key={swatch.hex}
                type="button"
                title={swatch.label}
                onClick={() => {
                  setActiveAutoId(null);
                  setBeauty(
                    {
                      lipColor: swatch.hex,
                      lipTint: b.lipTint === 0 ? 25 : b.lipTint,
                    },
                    true
                  );
                }}
                className={`w-6 h-6 rounded-full border transition cursor-pointer ${
                  b.lipColor.toLowerCase() === swatch.hex
                    ? 'border-white scale-110 ring-2 ring-pink-400'
                    : 'border-white/25 hover:scale-105'
                }`}
                style={{ backgroundColor: swatch.hex }}
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
