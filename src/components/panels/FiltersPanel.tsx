import React, { useRef, useState } from 'react';
import { Sparkles, Trash2, Upload } from 'lucide-react';
import { FILTER_PRESETS, PRESET_CATEGORIES } from '../../constants/presets';
import { useEditorStore } from '../../store/useEditorStore';
import { PresetCategory } from '../../types/editor';
import { parseLightroomXmp } from '../../utils/xmpParser';
import { SliderRow } from './SliderRow';

export const FiltersPanel: React.FC = () => {
  const xmpInputRef = useRef<HTMLInputElement>(null);
  const [selectedCategory, setSelectedCategory] = useState<'all' | PresetCategory>('all');
  const [importNotice, setImportNotice] = useState<string | null>(null);

  const {
    activePresetId,
    presetIntensity,
    customPresets,
    applyPreset,
    setPresetIntensity,
    addCustomPresets,
    removeCustomPreset,
    commitHistory,
  } = useEditorStore();

  const allPresets = [...customPresets, ...FILTER_PRESETS];
  const visiblePresets =
    selectedCategory === 'all'
      ? allPresets
      : allPresets.filter((p) => p.category === selectedCategory);

  const handleImportXmp = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    if (files.length === 0) return;

    const parsed = await Promise.all(
      files.map(async (file) => {
        const text = await file.text();
        return parseLightroomXmp(text, file.name);
      })
    );

    addCustomPresets(parsed);
    setSelectedCategory('custom');
    if (parsed[0]) {
      applyPreset(parsed[0].id, 100);
    }
    setImportNotice(`Đã nhập thành công ${parsed.length} bộ lọc Lightroom (.xmp)!`);
    e.target.value = '';
  };

  return (
    <div className="space-y-4">
      <input
        ref={xmpInputRef}
        type="file"
        accept=".xmp,text/xml,application/xml"
        multiple
        onChange={handleImportXmp}
        className="hidden"
      />

      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold text-white">Bộ lọc màu Lightroom</h2>
          <p className="text-[11px] text-slate-400 mt-0.5">
            {allPresets.length} công thức màu phổ biến — chọn 1 chạm
          </p>
        </div>
        <button
          onClick={() => xmpInputRef.current?.click()}
          title="Nhập file Preset Lightroom (.xmp) tải từ trên mạng"
          className="shrink-0 px-2.5 py-1.5 rounded-lg bg-indigo-500/20 hover:bg-indigo-500/30 border border-indigo-400/40 text-[11px] font-medium text-indigo-200 flex items-center gap-1 transition cursor-pointer"
        >
          <Upload className="w-3 h-3" />
          <span>Nhập .xmp</span>
        </button>
      </div>

      {importNotice && (
        <div className="px-3 py-2 rounded-xl bg-emerald-500/15 border border-emerald-400/30 text-[11px] text-emerald-200">
          {importNotice}
        </div>
      )}

      {/* Thanh trượt Cường độ bộ lọc */}
      {activePresetId !== 'original' && activePresetId !== 'custom' && (
        <div className="p-3 rounded-xl bg-[#1e212b] border border-white/10">
          <SliderRow
            label="Cường độ bộ lọc"
            value={presetIntensity}
            min={0}
            max={100}
            defaultValue={100}
            unit="%"
            onCommit={commitHistory}
            onChange={(v) => setPresetIntensity(v)}
          />
        </div>
      )}

      {/* Danh mục bộ lọc */}
      <div className="flex flex-wrap gap-1.5">
        {PRESET_CATEGORIES.map((cat) => {
          const isCustomEmpty = cat.id === 'custom' && customPresets.length === 0;
          if (isCustomEmpty) return null;
          const active = selectedCategory === cat.id;
          return (
            <button
              key={cat.id}
              onClick={() => setSelectedCategory(cat.id)}
              className={`px-2.5 py-1 rounded-full text-[11px] font-medium transition cursor-pointer ${
                active
                  ? 'bg-indigo-500 text-white shadow-sm'
                  : 'bg-[#1e212b] text-slate-300 hover:bg-white/10 border border-white/8'
              }`}
            >
              {cat.label}
              {cat.id === 'custom' ? ` (${customPresets.length})` : ''}
            </button>
          );
        })}
      </div>

      {/* Lưới các bộ lọc */}
      <div className="grid grid-cols-2 gap-2.5">
        {visiblePresets.map((preset) => {
          const selected = activePresetId === preset.id;
          const isCustom = preset.category === 'custom';
          return (
            <div
              key={preset.id}
              onClick={() => applyPreset(preset.id, 100)}
              className={`relative group text-left p-2.5 rounded-xl border transition cursor-pointer ${
                selected
                  ? 'border-indigo-400 bg-indigo-500/15 ring-1 ring-indigo-400/40'
                  : 'border-white/10 bg-[#1e212b] hover:border-white/25'
              }`}
            >
              {isCustom && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    removeCustomPreset(preset.id);
                  }}
                  title="Xóa bộ lọc đã nhập"
                  className="absolute top-2 right-2 p-1 rounded-md bg-black/50 text-slate-300 hover:text-rose-400 opacity-0 group-hover:opacity-100 transition cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              )}

              <div
                className={`h-9 w-full rounded-lg bg-gradient-to-br ${preset.accent} mb-2 flex items-center justify-center`}
              >
                <Sparkles className="w-3.5 h-3.5 text-white/85" />
              </div>
              <div className="text-xs font-semibold text-white leading-tight truncate">
                {preset.name}
              </div>
              <div className="text-[10px] text-slate-400 leading-snug mt-0.5 line-clamp-2">
                {preset.description}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
