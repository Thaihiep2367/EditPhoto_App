import React, { useState } from 'react';
import { RotateCcw, Sparkles, Wand2 } from 'lucide-react';
import { BEAUTY_AUTO_PRESETS } from '../../constants/presets';
import { useEditorStore } from '../../store/useEditorStore';
import { SliderRow } from './SliderRow';

export const BeautyPanel: React.FC = () => {
  const { adjustments, setBeauty, resetBeauty, commitHistory } = useEditorStore();
  const [activeAutoId, setActiveAutoId] = useState<string | null>(null);

  const b = adjustments.beauty;
  const hasAnyBeauty =
    b.skinSmooth > 0 ||
    b.skinBrighten > 0 ||
    b.skinRosy > 0 ||
    b.eyeWhiten > 0 ||
    b.blemishSoft > 0;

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
            Tự động nhận diện vùng da, giữ nguyên nét mắt & môi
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
          label="Mịn da (giữ nét mắt/môi)"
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
      </div>

      <p className="text-[11px] text-slate-400 leading-relaxed bg-[#1e212b]/70 p-2.5 rounded-xl border border-white/6">
        Mẹo: Bật nút <strong className="text-slate-200">So sánh</strong> ở thanh trên cùng để kéo qua lại xem sự khác biệt của làn da trước & sau khi làm đẹp.
      </p>
    </div>
  );
};
