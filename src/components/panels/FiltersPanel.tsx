import React, { useRef, useState } from 'react';
import { BookmarkPlus, Download, Film, Smile, Sparkles, Trash2, Upload, XCircle } from 'lucide-react';
import { BUILTIN_LUTS, LUT_CATEGORIES, LutCategory, LutPreset } from '../../constants/luts';
import { createDefaultAdjustments, FILTER_PRESETS, PRESET_CATEGORIES } from '../../constants/presets';
import { useEditorStore } from '../../store/useEditorStore';
import { FilterPreset, PresetCategory } from '../../types/editor';
import { lut3dToDataUrl, parseCubeLut, preloadLutImage } from '../../utils/lut3d';
import { exportPresetToXmp, parseLightroomXmp } from '../../utils/xmpParser';
import { LiveFilterThumb } from './LiveFilterThumb';
import { SliderRow } from './SliderRow';

export const FiltersPanel: React.FC = () => {
  const xmpInputRef = useRef<HTMLInputElement>(null);
  const cubeInputRef = useRef<HTMLInputElement>(null);

  const [mode, setMode] = useState<'presets' | 'luts'>('presets');
  const [selectedCategory, setSelectedCategory] = useState<'all' | PresetCategory>('vietnam');
  const [selectedLutCategory, setSelectedLutCategory] = useState<'all' | LutCategory>('all');
  const [skinProtectApplied, setSkinProtectApplied] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [savingPreset, setSavingPreset] = useState(false);
  const [newPresetName, setNewPresetName] = useState('');

  const {
    imageSrc,
    layers,
    adjustments,
    activePresetId,
    presetIntensity,
    customPresets,
    activeLutId,
    customLuts,
    applyPreset,
    setPresetIntensity,
    addCustomPresets,
    removeCustomPreset,
    saveCurrentAsPreset,
    applyLut3D,
    setLutIntensity,
    addCustomLuts,
    removeCustomLut,
    applyAdjustmentsBatch,
    commitHistory,
  } = useEditorStore();

  const baseLayer = layers.find((l) => l.type === 'image');
  const previewSource = baseLayer?.customSrc ?? imageSrc;

  const allPresets = [...customPresets, ...FILTER_PRESETS];
  const visiblePresets =
    selectedCategory === 'all'
      ? allPresets
      : allPresets.filter((p) => p.category === selectedCategory);

  const allLuts = [...customLuts, ...BUILTIN_LUTS];
  const visibleLuts =
    selectedLutCategory === 'all'
      ? allLuts
      : allLuts.filter((l) => l.category === selectedLutCategory);

  const downloadXmpFile = (presetName: string, presetAdj: Partial<typeof adjustments>) => {
    const merged = {
      ...createDefaultAdjustments(),
      ...presetAdj,
      hsl: { ...createDefaultAdjustments().hsl, ...(presetAdj.hsl ?? {}) },
      curves: { ...createDefaultAdjustments().curves, ...(presetAdj.curves ?? {}) },
    };
    const xml = exportPresetToXmp(presetName, merged);
    const blob = new Blob([xml], { type: 'application/rdf+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${presetName.toLowerCase().replace(/[^a-z0-9-_]+/gi, '-') || 'preset'}.xmp`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleSaveCurrentPreset = () => {
    const name = newPresetName.trim() || `Màu của tôi ${customPresets.length + 1}`;
    saveCurrentAsPreset(name);
    setSelectedCategory('custom');
    setNewPresetName('');
    setSavingPreset(false);
    setNotice(`Đã lưu bộ lọc "${name}" vào mục Của tôi!`);
  };

  const handleExportPreset = (preset: FilterPreset, e: React.MouseEvent) => {
    e.stopPropagation();
    downloadXmpFile(preset.name, preset.adjustments);
  };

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
    if (parsed[0]) applyPreset(parsed[0].id, 100);
    setNotice(`Đã nhập thành công ${parsed.length} bộ lọc Lightroom (.xmp)!`);
    e.target.value = '';
  };

  const handleImportCube = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    if (files.length === 0) return;

    const imported: LutPreset[] = [];
    for (const file of files) {
      try {
        const text = await file.text();
        const parsed = parseCubeLut(text, file.name);
        const dataUrl = lut3dToDataUrl(parsed);
        await preloadLutImage(dataUrl);
        imported.push({
          id: `cube-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          name: parsed.title,
          category: 'custom',
          tag: 'File .cube',
          url: dataUrl,
          size: parsed.size,
          accent: 'from-indigo-500 to-emerald-500',
        });
      } catch (err) {
        console.warn('Lỗi đọc file .cube:', file.name, err);
      }
    }

    if (imported.length > 0) {
      addCustomLuts(imported);
      setSelectedLutCategory('custom');
      applyLut3D(imported[0], 100);
      setNotice(`Đã nhập thành công ${imported.length} LUT 3D (.cube)!`);
    } else {
      setNotice('Không đọc được file .cube đã chọn. Vui lòng kiểm tra định dạng.');
    }
    e.target.value = '';
  };

  const handleSelectLut = async (lut: LutPreset) => {
    if (activeLutId === lut.id) {
      applyLut3D(null);
      setSkinProtectApplied(false);
      return;
    }
    await preloadLutImage(lut.url).catch(() => {});
    // Mặc định 75% để màu LUT phương Tây dịu và tự nhiên hơn với ảnh người Việt
    applyLut3D(
      lut,
      adjustments.lutIntensity && adjustments.lutIntensity > 0 ? adjustments.lutIntensity : 75
    );
  };

  const handleApplySkinProtect = () => {
    const next = {
      ...adjustments,
      shadows: Math.max(adjustments.shadows, 16),
      tint: Math.max(adjustments.tint, 6),
      hsl: {
        ...adjustments.hsl,
        orange: {
          ...adjustments.hsl.orange,
          saturation: Math.min(adjustments.hsl.orange.saturation, -12),
          luminance: Math.max(adjustments.hsl.orange.luminance, 20),
        },
        yellow: {
          ...adjustments.hsl.yellow,
          saturation: Math.min(adjustments.hsl.yellow.saturation, -14),
        },
      },
    };
    applyAdjustmentsBatch(next);
    setSkinProtectApplied(true);
    setNotice('Đã bật Giữ da sáng tự nhiên cho LUT 3D đang chọn!');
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
      <input
        ref={cubeInputRef}
        type="file"
        accept=".cube,text/plain"
        multiple
        onChange={handleImportCube}
        className="hidden"
      />

      {/* Chuyển đổi giữa Bộ lọc Lightroom (Hợp da Việt) và LUT 3D (.cube) */}
      <div className="grid grid-cols-2 gap-1 bg-[#12141c] p-1 rounded-xl border border-white/8">
        <button
          onClick={() => {
            setMode('presets');
            setNotice(null);
          }}
          className={`py-1.5 px-2 rounded-lg text-[11px] font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer ${
            mode === 'presets'
              ? 'bg-indigo-500/25 text-indigo-200 ring-1 ring-indigo-400/50'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <Sparkles className="w-3.5 h-3.5" />
          <span>Lightroom ({allPresets.length})</span>
        </button>
        <button
          onClick={() => {
            setMode('luts');
            setNotice(null);
          }}
          className={`py-1.5 px-2 rounded-lg text-[11px] font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer ${
            mode === 'luts'
              ? 'bg-indigo-500/25 text-indigo-200 ring-1 ring-indigo-400/50'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <Film className="w-3.5 h-3.5" />
          <span>LUT 3D ({allLuts.length})</span>
        </button>
      </div>

      {notice && (
        <div className="px-3 py-2 rounded-xl bg-emerald-500/15 border border-emerald-400/30 text-[11px] text-emerald-200">
          {notice}
        </div>
      )}

      {/* === TAB 1: LUT 3D (.CUBE) === */}
      {mode === 'luts' && (
        <>
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-white">Kho LUT 3D (.cube)</h2>
              <p className="text-[11px] text-slate-400 mt-0.5">
                Xử lý màu chuẩn 3D trên GPU · hỗ trợ nạp thêm .cube
              </p>
            </div>
            <button
              onClick={() => cubeInputRef.current?.click()}
              title="Nhập thêm file LUT .cube từ máy tính hoặc Google Drive"
              className="shrink-0 px-2.5 py-1.5 rounded-lg bg-indigo-500/20 hover:bg-indigo-500/30 border border-indigo-400/40 text-[11px] font-medium text-indigo-200 flex items-center gap-1 transition cursor-pointer"
            >
              <Upload className="w-3 h-3" />
              <span>Nhập .cube</span>
            </button>
          </div>

          {activeLutId && (
            <div className="p-3 rounded-xl bg-[#1e212b] border border-indigo-400/35 space-y-2.5">
              <SliderRow
                label="Cường độ LUT 3D"
                value={adjustments.lutIntensity ?? 75}
                min={0}
                max={100}
                defaultValue={75}
                unit="%"
                onCommit={commitHistory}
                onChange={(v) => setLutIntensity(v)}
              />
              <button
                onClick={handleApplySkinProtect}
                className={`w-full py-1.5 rounded-lg border text-[11px] font-medium flex items-center justify-center gap-1.5 transition cursor-pointer ${
                  skinProtectApplied
                    ? 'bg-pink-500/20 border-pink-400 text-pink-200'
                    : 'bg-white/6 hover:bg-pink-500/15 border-white/10 text-slate-200'
                }`}
              >
                <Smile className="w-3.5 h-3.5 text-pink-300" />
                <span>Giữ da sáng tự nhiên (Hợp da Việt)</span>
              </button>
              <button
                onClick={() => {
                  applyLut3D(null);
                  setSkinProtectApplied(false);
                }}
                className="w-full py-1.5 rounded-lg bg-white/6 hover:bg-rose-500/15 text-[11px] text-slate-300 hover:text-rose-300 flex items-center justify-center gap-1 transition cursor-pointer"
              >
                <XCircle className="w-3.5 h-3.5" />
                <span>Tắt LUT đang áp dụng</span>
              </button>
            </div>
          )}

          {/* Danh mục LUT */}
          <div className="flex flex-wrap gap-1.5">
            {LUT_CATEGORIES.map((cat) => {
              const count =
                cat.id === 'all'
                  ? allLuts.length
                  : allLuts.filter((l) => l.category === cat.id).length;
              if (cat.id !== 'all' && count === 0) return null;
              const active = selectedLutCategory === cat.id;
              return (
                <button
                  key={cat.id}
                  onClick={() => setSelectedLutCategory(cat.id)}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-medium transition cursor-pointer ${
                    active
                      ? 'bg-indigo-500 text-white shadow-sm'
                      : 'bg-[#1e212b] text-slate-300 hover:bg-white/10 border border-white/8'
                  }`}
                >
                  {cat.label}
                  {cat.id === 'custom' ? ` (${customLuts.length})` : ''}
                </button>
              );
            })}
          </div>

          {/* Lưới LUT 3D */}
          <div className="grid grid-cols-2 gap-2.5">
            {visibleLuts.map((lut) => {
              const selected = activeLutId === lut.id;
              const isCustom = lut.category === 'custom';
              return (
                <div
                  key={lut.id}
                  onClick={() => handleSelectLut(lut)}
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
                        removeCustomLut(lut.id);
                      }}
                      title="Xóa LUT này"
                      className="absolute top-2 right-2 p-1 rounded-md bg-black/60 text-slate-200 hover:text-rose-400 opacity-0 group-hover:opacity-100 transition cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  )}

                  <LiveFilterThumb
                    imageSrc={previewSource}
                    itemId={lut.id}
                    accent={lut.accent}
                    lutUrl={lut.url}
                    lutSize={lut.size}
                    icon={<Film className="w-3.5 h-3.5 text-white/85" />}
                  />
                  <div className="text-xs font-semibold text-white leading-tight truncate">
                    {lut.name}
                  </div>
                  <div className="text-[10px] text-slate-400 mt-0.5 truncate">
                    {lut.tag} · 3D LUT
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}

      {/* === TAB 2: PRESET LIGHTROOM (.XMP) === */}
      {mode === 'presets' && (
        <>
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-white">Bộ lọc màu Lightroom</h2>
              <p className="text-[11px] text-slate-400 mt-0.5">
                Hỗ trợ lưu preset riêng và nhập/xuất file .xmp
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

          <div className="flex gap-1.5">
            <button
              onClick={() => setSavingPreset((v) => !v)}
              className="flex-1 py-1.5 px-2.5 rounded-lg bg-[#1e212b] hover:bg-white/10 border border-white/10 text-[11px] font-medium text-slate-200 flex items-center justify-center gap-1.5 transition cursor-pointer"
            >
              <BookmarkPlus className="w-3.5 h-3.5 text-violet-400" />
              <span>Lưu preset này</span>
            </button>
            <button
              onClick={() => downloadXmpFile('lumina-preset', adjustments)}
              title="Tải thông số màu hiện tại thành file Lightroom .xmp"
              className="py-1.5 px-2.5 rounded-lg bg-[#1e212b] hover:bg-white/10 border border-white/10 text-[11px] font-medium text-slate-200 flex items-center justify-center gap-1 transition cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-emerald-400" />
              <span>Xuất .xmp</span>
            </button>
          </div>

          {savingPreset && (
            <div className="p-2.5 rounded-xl bg-[#1e212b] border border-indigo-400/40 flex gap-1.5">
              <input
                type="text"
                value={newPresetName}
                onChange={(e) => setNewPresetName(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleSaveCurrentPreset()}
                placeholder="Đặt tên bộ lọc..."
                className="flex-1 min-w-0 rounded-lg bg-[#12141c] border border-white/12 px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-indigo-400"
              />
              <button
                onClick={handleSaveCurrentPreset}
                className="px-3 py-1.5 rounded-lg bg-indigo-500 hover:bg-indigo-400 text-xs font-semibold text-white cursor-pointer"
              >
                Lưu
              </button>
            </div>
          )}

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
                    <div className="absolute top-2 right-2 flex items-center gap-1 opacity-0 group-hover:opacity-100 transition">
                      <button
                        type="button"
                        onClick={(e) => handleExportPreset(preset, e)}
                        title="Xuất thành file .xmp"
                        className="p-1 rounded-md bg-black/60 text-slate-200 hover:text-emerald-400 cursor-pointer"
                      >
                        <Download className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          removeCustomPreset(preset.id);
                        }}
                        title="Xóa bộ lọc này"
                        className="p-1 rounded-md bg-black/60 text-slate-200 hover:text-rose-400 cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  )}

                  <LiveFilterThumb
                    imageSrc={previewSource}
                    itemId={preset.id}
                    accent={preset.accent}
                    presetAdjustments={preset.adjustments}
                    icon={<Sparkles className="w-3.5 h-3.5 text-white/85" />}
                  />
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
        </>
      )}
    </div>
  );
};
