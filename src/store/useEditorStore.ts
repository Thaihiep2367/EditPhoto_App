import { create } from 'zustand';
import {
  createDefaultAdjustments,
  createDefaultBeauty,
  createDefaultFrameWatermark,
  createDefaultHsl,
  DEFAULT_TRANSFORM,
  FILTER_PRESETS,
} from '../constants/presets';
import { LutPreset } from '../constants/luts';
import { createDefaultCurves } from '../utils/curveLut';
import { InpaintStroke } from '../utils/aiTools';
import { SavedDraft, saveCustomLuts, saveCustomPresets } from '../utils/storage';
import {
  Adjustments,
  BeautySettings,
  BrushSettings,
  BrushStroke,
  CropRect,
  CurveChannel,
  CurvePoint,
  FilterPreset,
  FrameWatermarkSettings,
  HistorySnapshot,
  HslChannel,
  HslColorKey,
  Layer,
  MaskBrushSettings,
  MaskStroke,
  OverlayImageData,
  ShapeKind,
  ShapeLayerData,
  TextLayerData,
  ToolId,
  TransformState,
} from '../types/editor';

const MAX_HISTORY = 40;

function createBaseLayers(): Layer[] {
  return [
    {
      id: 'layer-base-image',
      name: 'Ảnh gốc',
      type: 'image',
      visible: true,
      opacity: 100,
      blendMode: 'source-over',
      locked: false,
    },
  ];
}

function cloneLayer(l: Layer): Layer {
  return {
    ...l,
    strokes: l.strokes
      ? l.strokes.map((s) => ({ ...s, points: [...s.points] }))
      : undefined,
    textData: l.textData ? { ...l.textData } : undefined,
    shapeData: l.shapeData ? { ...l.shapeData } : undefined,
    overlayData: l.overlayData ? { ...l.overlayData } : undefined,
    mask: l.mask
      ? {
          ...l.mask,
          strokes: l.mask.strokes.map((ms) => ({
            ...ms,
            points: [...ms.points],
          })),
        }
      : undefined,
  };
}

function cloneAdjustments(a: Adjustments): Adjustments {
  const hsl = createDefaultHsl();
  (Object.keys(hsl) as HslColorKey[]).forEach((k) => {
    hsl[k] = { ...(a.hsl?.[k] ?? hsl[k]) };
  });
  const baseCurves = createDefaultCurves();
  return {
    ...createDefaultAdjustments(),
    ...a,
    hsl,
    beauty: { ...createDefaultBeauty(), ...(a.beauty ?? {}) },
    frameWatermark: { ...createDefaultFrameWatermark(), ...(a.frameWatermark ?? {}) },
    curves: {
      rgb: (a.curves?.rgb ?? baseCurves.rgb).map((p) => ({ ...p })),
      r: (a.curves?.r ?? baseCurves.r).map((p) => ({ ...p })),
      g: (a.curves?.g ?? baseCurves.g).map((p) => ({ ...p })),
      b: (a.curves?.b ?? baseCurves.b).map((p) => ({ ...p })),
    },
  };
}

function scalePresetAdjustments(pa: Partial<Adjustments>, intensity: number): Adjustments {
  const factor = Math.max(0, Math.min(1, intensity / 100));
  const scaled = createDefaultAdjustments();

  (Object.keys(pa) as (keyof Adjustments)[]).forEach((k) => {
    const val = pa[k];
    if (typeof val === 'number') {
      (scaled as unknown as Record<string, number | string>)[k] = Number(
        (val * factor).toFixed(1)
      );
    } else if (typeof val === 'string') {
      (scaled as unknown as Record<string, number | string>)[k] = val;
    }
  });

  if (pa.hsl) {
    (Object.keys(scaled.hsl) as HslColorKey[]).forEach((cKey) => {
      const ch = pa.hsl![cKey];
      if (!ch) return;
      scaled.hsl[cKey] = {
        hue: Math.round(ch.hue * factor),
        saturation: Math.round(ch.saturation * factor),
        luminance: Math.round(ch.luminance * factor),
      };
    });
  }

  if (pa.curves) {
    (['rgb', 'r', 'g', 'b'] as CurveChannel[]).forEach((ch) => {
      const pts = pa.curves![ch];
      if (!pts) return;
      scaled.curves[ch] = pts.map((p) => ({
        x: p.x,
        y: Math.round(p.x + (p.y - p.x) * factor),
      }));
    });
  }

  return scaled;
}

function cloneSnapshot(
  adjustments: Adjustments,
  transform: TransformState,
  layers: Layer[],
  activePresetId: string,
  label?: string
): HistorySnapshot {
  return {
    adjustments: cloneAdjustments(adjustments),
    transform: {
      ...transform,
      crop: { ...transform.crop },
    },
    layers: layers.map(cloneLayer),
    activePresetId,
    label,
    timestamp: Date.now(),
  };
}

const SHAPE_NAMES: Record<ShapeKind, string> = {
  rect: 'Hình chữ nhật',
  circle: 'Hình tròn',
  arrow: 'Mũi tên',
  line: 'Đường thẳng',
  star: 'Ngôi sao',
};

interface EditorStore {
  // Ảnh nguồn
  imageSrc: string | null;
  imageName: string;
  naturalWidth: number;
  naturalHeight: number;

  // Trạng thái giao diện
  activeTool: ToolId;
  zoom: number;
  isComparing: boolean;
  compareSplit: number; // 0..100 (vị trí thanh kéo so sánh trước/sau)
  showExportModal: boolean;
  showBatchModal: boolean;
  faceMaskVersion: number;

  // Dữ liệu chỉnh sửa
  adjustments: Adjustments;
  copiedAdjustments: Adjustments | null;
  activePresetId: string;
  presetIntensity: number; // 0 .. 100
  customPresets: FilterPreset[];
  activeLutId: string | null;
  customLuts: LutPreset[];
  transform: TransformState;
  layers: Layer[];
  activeLayerId: string;
  brushSettings: BrushSettings;
  maskBrushSettings: MaskBrushSettings;

  // Trạng thái công cụ AI
  aiSubMode: 'bg' | 'inpaint' | 'enhance';
  inpaintBrushSize: number;
  inpaintStrokes: InpaintStroke[];

  // Lịch sử Undo / Redo
  past: HistorySnapshot[];
  future: HistorySnapshot[];

  // Hành động chung
  loadImage: (src: string, name: string, width: number, height: number) => void;
  restoreDraft: (draft: SavedDraft) => void;
  closeImage: () => void;
  setActiveTool: (tool: ToolId) => void;
  setZoom: (zoom: number) => void;
  setIsComparing: (val: boolean) => void;
  setCompareSplit: (val: number) => void;
  setShowExportModal: (val: boolean) => void;
  setShowBatchModal: (val: boolean) => void;
  bumpFaceMaskVersion: () => void;

  // Chỉnh màu & Bộ lọc
  setAdjustment: <K extends keyof Adjustments>(key: K, value: Adjustments[K]) => void;
  applyAdjustmentsBatch: (next: Adjustments) => void;
  copyAdjustments: () => void;
  pasteAdjustments: () => void;
  saveCurrentAsPreset: (name: string) => FilterPreset;
  setHslChannel: (color: HslColorKey, patch: Partial<HslChannel>) => void;
  resetHsl: () => void;
  setBeauty: (patch: Partial<BeautySettings>, pushHistory?: boolean) => void;
  resetBeauty: () => void;
  setFrameWatermark: (patch: Partial<FrameWatermarkSettings>, pushHistory?: boolean) => void;
  resetFrameWatermark: () => void;
  setCurvePoints: (channel: CurveChannel, points: CurvePoint[]) => void;
  resetCurve: (channel?: CurveChannel) => void;
  commitHistory: () => void;
  applyPreset: (presetId: string, intensity?: number) => void;
  setPresetIntensity: (intensity: number) => void;
  setCustomPresets: (presets: FilterPreset[]) => void;
  addCustomPresets: (presets: FilterPreset[]) => void;
  removeCustomPreset: (presetId: string) => void;
  applyLut3D: (lut: LutPreset | null, intensity?: number) => void;
  setLutIntensity: (intensity: number) => void;
  setCustomLuts: (luts: LutPreset[]) => void;
  addCustomLuts: (luts: LutPreset[]) => void;
  removeCustomLut: (lutId: string) => void;
  resetAdjustments: () => void;

  // Cắt, xoay, lật
  rotate90: (direction: 'cw' | 'ccw') => void;
  setFineRotation: (deg: number) => void;
  flip: (axis: 'x' | 'y') => void;
  setCrop: (crop: CropRect, pushHistory?: boolean) => void;
  resetCrop: () => void;

  // Công cụ vẽ
  updateBrushSettings: (patch: Partial<BrushSettings>) => void;
  addStroke: (stroke: BrushStroke) => void;

  // Công cụ Mặt nạ lớp (Layer Mask)
  updateMaskBrushSettings: (patch: Partial<MaskBrushSettings>) => void;
  enableLayerMask: (layerId: string) => void;
  toggleMaskEnabled: (layerId: string) => void;
  invertLayerMask: (layerId: string) => void;
  clearLayerMask: (layerId: string) => void;
  removeLayerMask: (layerId: string) => void;
  addMaskStroke: (layerId: string, stroke: MaskStroke) => void;

  // Layer, Chữ, Hình khối & Ảnh chồng
  setActiveLayerId: (id: string) => void;
  addDrawingLayer: () => string;
  addTextLayer: (initialText?: string) => string;
  addShapeLayer: (kind: ShapeKind) => string;
  addOverlayImageLayer: (src: string, name: string, aspectRatio: number) => string;
  duplicateLayer: (id: string) => void;
  updateLayer: (id: string, patch: Partial<Layer>, pushHistory?: boolean) => void;
  updateTextLayer: (id: string, patch: Partial<TextLayerData>, pushHistory?: boolean) => void;
  updateShapeLayer: (id: string, patch: Partial<ShapeLayerData>, pushHistory?: boolean) => void;
  updateOverlayLayer: (id: string, patch: Partial<OverlayImageData>, pushHistory?: boolean) => void;
  deleteLayer: (id: string) => void;
  moveLayer: (id: string, direction: 'up' | 'down') => void;

  // Công cụ AI
  setAiSubMode: (mode: 'bg' | 'inpaint' | 'enhance') => void;
  setInpaintBrushSize: (size: number) => void;
  addInpaintStroke: (stroke: InpaintStroke) => void;
  clearInpaintStrokes: () => void;
  applyAiResultToBaseImage: (dataUrl: string, newWidth?: number, newHeight?: number) => void;

  // Lịch sử & Đặt lại
  undo: () => void;
  redo: () => void;
  jumpToPast: (index: number) => void;
  resetAll: () => void;
}

export const useEditorStore = create<EditorStore>((set, get) => {
  const pushHistory = () => {
    const s = get();
    const snap = cloneSnapshot(s.adjustments, s.transform, s.layers, s.activePresetId);
    return [...s.past.slice(-(MAX_HISTORY - 1)), snap];
  };

  return {
    imageSrc: null,
    imageName: 'anh-chinh-sua',
    naturalWidth: 0,
    naturalHeight: 0,

    activeTool: 'adjust',
    zoom: 1,
    isComparing: false,
    compareSplit: 50,
    showExportModal: false,
    showBatchModal: false,
    faceMaskVersion: 0,

    adjustments: createDefaultAdjustments(),
    copiedAdjustments: null,
    activePresetId: 'original',
    presetIntensity: 100,
    customPresets: [],
    activeLutId: null,
    customLuts: [],
    transform: { ...DEFAULT_TRANSFORM, crop: { ...DEFAULT_TRANSFORM.crop } },
    layers: createBaseLayers(),
    activeLayerId: 'layer-base-image',
    brushSettings: {
      color: '#ef4444',
      size: 16,
      opacity: 100,
      isEraser: false,
    },
    maskBrushSettings: {
      mode: 'hide',
      size: 48,
      softness: 35,
    },

    aiSubMode: 'bg',
    inpaintBrushSize: 42,
    inpaintStrokes: [],

    past: [],
    future: [],

    loadImage: (src, name, width, height) =>
      set({
        imageSrc: src,
        imageName: name.replace(/\.[^/.]+$/, '') || 'anh-chinh-sua',
        naturalWidth: width,
        naturalHeight: height,
        activeTool: 'adjust',
        zoom: 1,
        isComparing: false,
        adjustments: createDefaultAdjustments(),
        activePresetId: 'original',
        presetIntensity: 100,
        activeLutId: null,
        transform: { ...DEFAULT_TRANSFORM, crop: { ...DEFAULT_TRANSFORM.crop } },
        layers: createBaseLayers(),
        activeLayerId: 'layer-base-image',
        inpaintStrokes: [],
        past: [],
        future: [],
      }),

    restoreDraft: (draft) =>
      set({
        imageSrc: draft.imageSrc,
        imageName: draft.imageName,
        naturalWidth: draft.naturalWidth,
        naturalHeight: draft.naturalHeight,
        activeTool: 'adjust',
        zoom: 1,
        isComparing: false,
        adjustments: cloneAdjustments(draft.adjustments),
        activePresetId: draft.activePresetId || 'original',
        presetIntensity: draft.presetIntensity ?? 100,
        transform: {
          ...DEFAULT_TRANSFORM,
          ...draft.transform,
          crop: { ...DEFAULT_TRANSFORM.crop, ...(draft.transform?.crop ?? {}) },
        },
        layers: draft.layers?.length ? draft.layers : createBaseLayers(),
        activeLayerId: draft.layers?.[draft.layers.length - 1]?.id ?? 'layer-base-image',
        inpaintStrokes: [],
        past: [],
        future: [],
      }),

    closeImage: () =>
      set({
        imageSrc: null,
        naturalWidth: 0,
        naturalHeight: 0,
        past: [],
        future: [],
      }),

    setActiveTool: (tool) => set({ activeTool: tool }),
    setZoom: (zoom) => set({ zoom: Math.min(4, Math.max(0.25, zoom)) }),
    setIsComparing: (val) => set({ isComparing: val }),
    setCompareSplit: (val) => set({ compareSplit: Math.min(98, Math.max(2, val)) }),
    setShowExportModal: (val) => set({ showExportModal: val }),
    setShowBatchModal: (val) => set({ showBatchModal: val }),
    bumpFaceMaskVersion: () => set((s) => ({ faceMaskVersion: s.faceMaskVersion + 1 })),

    setAdjustment: (key, value) =>
      set((s) => ({
        adjustments: { ...s.adjustments, [key]: value },
        activePresetId: 'custom',
      })),

    applyAdjustmentsBatch: (next) =>
      set({
        past: pushHistory(),
        future: [],
        adjustments: cloneAdjustments(next),
        activePresetId: 'custom',
      }),

    copyAdjustments: () =>
      set((s) => ({
        copiedAdjustments: cloneAdjustments(s.adjustments),
      })),

    pasteAdjustments: () =>
      set((s) => {
        if (!s.copiedAdjustments) return s;
        return {
          past: pushHistory(),
          future: [],
          adjustments: cloneAdjustments(s.copiedAdjustments),
          activePresetId: 'custom',
        };
      }),

    saveCurrentAsPreset: (name) => {
      const s = get();
      const preset: FilterPreset = {
        id: `my-preset-${Date.now()}`,
        name: name.trim() || 'Bộ lọc của tôi',
        category: 'custom',
        description: 'Preset tự lưu từ thông số hiện tại',
        accent: 'from-violet-500 to-fuchsia-500',
        adjustments: cloneAdjustments(s.adjustments),
      };
      const next = [preset, ...s.customPresets];
      saveCustomPresets(next);
      set({
        customPresets: next,
        activePresetId: preset.id,
        presetIntensity: 100,
      });
      return preset;
    },

    setHslChannel: (color, patch) =>
      set((s) => ({
        adjustments: {
          ...s.adjustments,
          hsl: {
            ...s.adjustments.hsl,
            [color]: { ...s.adjustments.hsl[color], ...patch },
          },
        },
        activePresetId: 'custom',
      })),

    resetHsl: () =>
      set((s) => ({
        past: pushHistory(),
        future: [],
        adjustments: {
          ...s.adjustments,
          hsl: createDefaultHsl(),
        },
        activePresetId: 'custom',
      })),

    setBeauty: (patch, shouldPushHistory = false) =>
      set((s) => ({
        past: shouldPushHistory ? pushHistory() : s.past,
        future: shouldPushHistory ? [] : s.future,
        adjustments: {
          ...s.adjustments,
          beauty: { ...s.adjustments.beauty, ...patch },
        },
      })),

    resetBeauty: () =>
      set((s) => ({
        past: pushHistory(),
        future: [],
        adjustments: {
          ...s.adjustments,
          beauty: createDefaultBeauty(),
        },
      })),

    setFrameWatermark: (patch, shouldPushHistory = false) =>
      set((s) => ({
        past: shouldPushHistory ? pushHistory() : s.past,
        future: shouldPushHistory ? [] : s.future,
        adjustments: {
          ...s.adjustments,
          frameWatermark: {
            ...createDefaultFrameWatermark(),
            ...(s.adjustments.frameWatermark ?? {}),
            ...patch,
          },
        },
      })),

    resetFrameWatermark: () =>
      set((s) => ({
        past: pushHistory(),
        future: [],
        adjustments: {
          ...s.adjustments,
          frameWatermark: createDefaultFrameWatermark(),
        },
      })),

    setCurvePoints: (channel, points) =>
      set((s) => ({
        adjustments: {
          ...s.adjustments,
          curves: {
            ...s.adjustments.curves,
            [channel]: points,
          },
        },
        activePresetId: 'custom',
      })),

    resetCurve: (channel) =>
      set((s) => ({
        past: pushHistory(),
        future: [],
        adjustments: {
          ...s.adjustments,
          curves: channel
            ? {
                ...s.adjustments.curves,
                [channel]: [
                  { x: 0, y: 0 },
                  { x: 255, y: 255 },
                ],
              }
            : createDefaultCurves(),
        },
        activePresetId: 'custom',
      })),

    commitHistory: () =>
      set({
        past: pushHistory(),
        future: [],
      }),

    applyPreset: (presetId, intensity = 100) => {
      const s = get();
      const preset = [...FILTER_PRESETS, ...s.customPresets].find((p) => p.id === presetId);
      if (!preset) return;

      set({
        past: pushHistory(),
        future: [],
        activePresetId: presetId,
        presetIntensity: intensity,
        adjustments: scalePresetAdjustments(preset.adjustments, intensity),
      });
    },

    setPresetIntensity: (intensity) => {
      const s = get();
      const preset = [...FILTER_PRESETS, ...s.customPresets].find(
        (p) => p.id === s.activePresetId
      );
      if (!preset) {
        set({ presetIntensity: intensity });
        return;
      }

      set({
        presetIntensity: intensity,
        adjustments: scalePresetAdjustments(preset.adjustments, intensity),
      });
    },

    setCustomPresets: (presets) => set({ customPresets: presets }),

    addCustomPresets: (presets) =>
      set((s) => {
        const next = [...presets, ...s.customPresets];
        saveCustomPresets(next);
        return { customPresets: next };
      }),

    removeCustomPreset: (presetId) =>
      set((s) => {
        const next = s.customPresets.filter((p) => p.id !== presetId);
        saveCustomPresets(next);
        return { customPresets: next };
      }),

    applyLut3D: (lut, intensity = 100) =>
      set((s) => ({
        past: pushHistory(),
        future: [],
        activeLutId: lut ? lut.id : null,
        adjustments: {
          ...s.adjustments,
          lutUrl: lut ? lut.url : undefined,
          lutSize: lut ? lut.size : undefined,
          lutIntensity: lut ? intensity : 0,
        },
      })),

    setLutIntensity: (intensity) =>
      set((s) => ({
        adjustments: {
          ...s.adjustments,
          lutIntensity: intensity,
        },
      })),

    setCustomLuts: (luts) => set({ customLuts: luts }),

    addCustomLuts: (luts) =>
      set((s) => {
        const next = [...luts, ...s.customLuts];
        saveCustomLuts(next);
        return { customLuts: next };
      }),

    removeCustomLut: (lutId) =>
      set((s) => {
        const next = s.customLuts.filter((l) => l.id !== lutId);
        saveCustomLuts(next);
        return {
          customLuts: next,
          activeLutId: s.activeLutId === lutId ? null : s.activeLutId,
        };
      }),

    resetAdjustments: () =>
      set({
        past: pushHistory(),
        future: [],
        activePresetId: 'original',
        presetIntensity: 100,
        adjustments: createDefaultAdjustments(),
      }),

    rotate90: (direction) =>
      set((s) => ({
        past: pushHistory(),
        future: [],
        transform: {
          ...s.transform,
          rotation: (s.transform.rotation + (direction === 'cw' ? 90 : 270)) % 360,
        },
      })),

    setFineRotation: (deg) =>
      set((s) => ({
        transform: { ...s.transform, fineRotation: deg },
      })),

    flip: (axis) =>
      set((s) => ({
        past: pushHistory(),
        future: [],
        transform: {
          ...s.transform,
          flipX: axis === 'x' ? !s.transform.flipX : s.transform.flipX,
          flipY: axis === 'y' ? !s.transform.flipY : s.transform.flipY,
        },
      })),

    setCrop: (crop, shouldPushHistory = false) =>
      set((s) => ({
        past: shouldPushHistory ? pushHistory() : s.past,
        future: shouldPushHistory ? [] : s.future,
        transform: { ...s.transform, crop },
      })),

    resetCrop: () =>
      set((s) => ({
        past: pushHistory(),
        future: [],
        transform: {
          ...s.transform,
          fineRotation: 0,
          crop: { x: 0, y: 0, width: 1, height: 1 },
        },
      })),

    updateBrushSettings: (patch) =>
      set((s) => ({
        brushSettings: { ...s.brushSettings, ...patch },
      })),

    addStroke: (stroke) => {
      const s = get();
      let targetLayer = s.layers.find(
        (l) => l.id === s.activeLayerId && l.type === 'drawing' && !l.locked
      );

      const nextLayers = [...s.layers];
      let nextActiveId = s.activeLayerId;

      if (!targetLayer) {
        const drawingCount = s.layers.filter((l) => l.type === 'drawing').length + 1;
        const newId = `layer-draw-${Date.now()}`;
        targetLayer = {
          id: newId,
          name: `Lớp vẽ ${drawingCount}`,
          type: 'drawing',
          visible: true,
          opacity: 100,
          blendMode: 'source-over',
          locked: false,
          strokes: [],
        };
        nextLayers.push(targetLayer);
        nextActiveId = newId;
      }

      const updatedLayers = nextLayers.map((l) =>
        l.id === targetLayer!.id
          ? { ...l, strokes: [...(l.strokes ?? []), stroke] }
          : l
      );

      set({
        past: pushHistory(),
        future: [],
        layers: updatedLayers,
        activeLayerId: nextActiveId,
      });
    },

    updateMaskBrushSettings: (patch) =>
      set((s) => ({
        maskBrushSettings: { ...s.maskBrushSettings, ...patch },
      })),

    enableLayerMask: (layerId) =>
      set((s) => ({
        past: pushHistory(),
        future: [],
        layers: s.layers.map((l) =>
          l.id === layerId
            ? {
                ...l,
                mask: l.mask
                  ? { ...l.mask, enabled: true }
                  : { enabled: true, inverted: false, strokes: [] },
              }
            : l
        ),
      })),

    toggleMaskEnabled: (layerId) =>
      set((s) => ({
        past: pushHistory(),
        future: [],
        layers: s.layers.map((l) =>
          l.id === layerId && l.mask
            ? { ...l, mask: { ...l.mask, enabled: !l.mask.enabled } }
            : l
        ),
      })),

    invertLayerMask: (layerId) =>
      set((s) => ({
        past: pushHistory(),
        future: [],
        layers: s.layers.map((l) =>
          l.id === layerId && l.mask
            ? { ...l, mask: { ...l.mask, inverted: !l.mask.inverted } }
            : l
        ),
      })),

    clearLayerMask: (layerId) =>
      set((s) => ({
        past: pushHistory(),
        future: [],
        layers: s.layers.map((l) =>
          l.id === layerId && l.mask
            ? { ...l, mask: { ...l.mask, inverted: false, strokes: [] } }
            : l
        ),
      })),

    removeLayerMask: (layerId) =>
      set((s) => ({
        past: pushHistory(),
        future: [],
        layers: s.layers.map((l) =>
          l.id === layerId ? { ...l, mask: undefined } : l
        ),
      })),

    addMaskStroke: (layerId, stroke) => {
      const s = get();
      const target = s.layers.find((l) => l.id === layerId);
      if (!target || target.locked) return;

      set({
        past: pushHistory(),
        future: [],
        layers: s.layers.map((l) => {
          if (l.id !== layerId) return l;
          const existing = l.mask ?? { enabled: true, inverted: false, strokes: [] };
          return {
            ...l,
            mask: {
              ...existing,
              enabled: true,
              strokes: [...existing.strokes, stroke],
            },
          };
        }),
      });
    },

    setActiveLayerId: (id) => set({ activeLayerId: id }),

    addDrawingLayer: () => {
      const s = get();
      const count = s.layers.filter((l) => l.type === 'drawing').length + 1;
      const newId = `layer-draw-${Date.now()}`;
      const newLayer: Layer = {
        id: newId,
        name: `Lớp vẽ ${count}`,
        type: 'drawing',
        visible: true,
        opacity: 100,
        blendMode: 'source-over',
        locked: false,
        strokes: [],
      };
      set({
        past: pushHistory(),
        future: [],
        layers: [...s.layers, newLayer],
        activeLayerId: newId,
      });
      return newId;
    },

    addTextLayer: (initialText = 'Nhập chữ của bạn') => {
      const s = get();
      const count = s.layers.filter((l) => l.type === 'text').length + 1;
      const newId = `layer-text-${Date.now()}`;
      const newLayer: Layer = {
        id: newId,
        name: `Văn bản ${count}`,
        type: 'text',
        visible: true,
        opacity: 100,
        blendMode: 'source-over',
        locked: false,
        textData: {
          text: initialText,
          x: 0.5,
          y: 0.5,
          fontSize: 56,
          color: '#ffffff',
          backgroundColor: 'transparent',
          fontFamily: 'Inter, system-ui, sans-serif',
          bold: true,
          italic: false,
          align: 'center',
        },
      };
      set({
        past: pushHistory(),
        future: [],
        layers: [...s.layers, newLayer],
        activeLayerId: newId,
      });
      return newId;
    },

    addShapeLayer: (kind) => {
      const s = get();
      const count = s.layers.filter((l) => l.type === 'shape').length + 1;
      const newId = `layer-shape-${Date.now()}`;
      const isLineLike = kind === 'line' || kind === 'arrow';
      const newLayer: Layer = {
        id: newId,
        name: `${SHAPE_NAMES[kind]} ${count}`,
        type: 'shape',
        visible: true,
        opacity: 100,
        blendMode: 'source-over',
        locked: false,
        shapeData: {
          kind,
          x: 0.5,
          y: 0.5,
          width: isLineLike ? 0.32 : 0.24,
          height: isLineLike ? 0.08 : 0.24,
          fillColor: isLineLike ? 'transparent' : '#6366f1',
          strokeColor: isLineLike ? '#f43f5e' : '#ffffff',
          strokeWidth: isLineLike ? 10 : 4,
          cornerRadius: 16,
          rotation: 0,
        },
      };
      set({
        past: pushHistory(),
        future: [],
        layers: [...s.layers, newLayer],
        activeLayerId: newId,
      });
      return newId;
    },

    addOverlayImageLayer: (src, name, aspectRatio) => {
      const s = get();
      const newId = `layer-overlay-${Date.now()}`;
      const cleanName = name.replace(/\.[^/.]+$/, '') || 'Ảnh chèn thêm';
      const newLayer: Layer = {
        id: newId,
        name: cleanName,
        type: 'overlay',
        visible: true,
        opacity: 100,
        blendMode: 'source-over',
        locked: false,
        overlayData: {
          src,
          x: 0.5,
          y: 0.5,
          scale: 0.38,
          rotation: 0,
          aspectRatio: aspectRatio || 1,
        },
      };
      set({
        past: pushHistory(),
        future: [],
        layers: [...s.layers, newLayer],
        activeLayerId: newId,
      });
      return newId;
    },

    duplicateLayer: (id) => {
      const s = get();
      const idx = s.layers.findIndex((l) => l.id === id);
      if (idx === -1) return;
      const orig = s.layers[idx];
      if (orig.type === 'image') return;
      const copy = cloneLayer(orig);
      copy.id = `layer-copy-${Date.now()}`;
      copy.name = `${orig.name} (bản sao)`;
      if (copy.textData) {
        copy.textData.x = Math.min(0.95, copy.textData.x + 0.03);
        copy.textData.y = Math.min(0.95, copy.textData.y + 0.03);
      }
      if (copy.shapeData) {
        copy.shapeData.x = Math.min(0.95, copy.shapeData.x + 0.03);
        copy.shapeData.y = Math.min(0.95, copy.shapeData.y + 0.03);
      }
      if (copy.overlayData) {
        copy.overlayData.x = Math.min(0.95, copy.overlayData.x + 0.03);
        copy.overlayData.y = Math.min(0.95, copy.overlayData.y + 0.03);
      }
      const next = [...s.layers];
      next.splice(idx + 1, 0, copy);
      set({
        past: pushHistory(),
        future: [],
        layers: next,
        activeLayerId: copy.id,
      });
    },

    updateLayer: (id, patch, shouldPushHistory = false) =>
      set((s) => ({
        past: shouldPushHistory ? pushHistory() : s.past,
        future: shouldPushHistory ? [] : s.future,
        layers: s.layers.map((l) => (l.id === id ? { ...l, ...patch } : l)),
      })),

    updateTextLayer: (id, patch, shouldPushHistory = false) =>
      set((s) => ({
        past: shouldPushHistory ? pushHistory() : s.past,
        future: shouldPushHistory ? [] : s.future,
        layers: s.layers.map((l) =>
          l.id === id && l.textData
            ? { ...l, textData: { ...l.textData, ...patch } }
            : l
        ),
      })),

    updateShapeLayer: (id, patch, shouldPushHistory = false) =>
      set((s) => ({
        past: shouldPushHistory ? pushHistory() : s.past,
        future: shouldPushHistory ? [] : s.future,
        layers: s.layers.map((l) =>
          l.id === id && l.shapeData
            ? { ...l, shapeData: { ...l.shapeData, ...patch } }
            : l
        ),
      })),

    updateOverlayLayer: (id, patch, shouldPushHistory = false) =>
      set((s) => ({
        past: shouldPushHistory ? pushHistory() : s.past,
        future: shouldPushHistory ? [] : s.future,
        layers: s.layers.map((l) =>
          l.id === id && l.overlayData
            ? { ...l, overlayData: { ...l.overlayData, ...patch } }
            : l
        ),
      })),

    deleteLayer: (id) => {
      const s = get();
      const target = s.layers.find((l) => l.id === id);
      if (!target || target.type === 'image') return;
      const remaining = s.layers.filter((l) => l.id !== id);
      set({
        past: pushHistory(),
        future: [],
        layers: remaining,
        activeLayerId: remaining[remaining.length - 1]?.id ?? 'layer-base-image',
      });
    },

    moveLayer: (id, direction) => {
      const s = get();
      const idx = s.layers.findIndex((l) => l.id === id);
      if (idx === -1) return;
      const targetIdx = direction === 'up' ? idx + 1 : idx - 1;
      if (targetIdx < 0 || targetIdx >= s.layers.length) return;
      const next = [...s.layers];
      const [item] = next.splice(idx, 1);
      next.splice(targetIdx, 0, item);
      set({
        past: pushHistory(),
        future: [],
        layers: next,
      });
    },

    setAiSubMode: (mode) => set({ aiSubMode: mode }),
    setInpaintBrushSize: (size) => set({ inpaintBrushSize: size }),
    addInpaintStroke: (stroke) =>
      set((s) => ({ inpaintStrokes: [...s.inpaintStrokes, stroke] })),
    clearInpaintStrokes: () => set({ inpaintStrokes: [] }),
    applyAiResultToBaseImage: (dataUrl, newWidth, newHeight) =>
      set((s) => ({
        past: pushHistory(),
        future: [],
        inpaintStrokes: [],
        naturalWidth: newWidth ?? s.naturalWidth,
        naturalHeight: newHeight ?? s.naturalHeight,
        layers: s.layers.map((l) =>
          l.type === 'image' ? { ...l, customSrc: dataUrl } : l
        ),
      })),

    undo: () => {
      const s = get();
      if (s.past.length === 0) return;
      const prev = s.past[s.past.length - 1];
      const current = cloneSnapshot(s.adjustments, s.transform, s.layers, s.activePresetId);
      set({
        adjustments: prev.adjustments,
        transform: prev.transform,
        layers: prev.layers,
        activePresetId: prev.activePresetId,
        past: s.past.slice(0, -1),
        future: [current, ...s.future.slice(0, MAX_HISTORY - 1)],
      });
    },

    redo: () => {
      const s = get();
      if (s.future.length === 0) return;
      const next = s.future[0];
      const current = cloneSnapshot(s.adjustments, s.transform, s.layers, s.activePresetId);
      set({
        adjustments: next.adjustments,
        transform: next.transform,
        layers: next.layers,
        activePresetId: next.activePresetId,
        past: [...s.past, current],
        future: s.future.slice(1),
      });
    },

    jumpToPast: (index) => {
      const s = get();
      if (index < 0 || index >= s.past.length) return;
      const target = s.past[index];
      const current = cloneSnapshot(s.adjustments, s.transform, s.layers, s.activePresetId);
      const skipped = s.past.slice(index + 1);
      set({
        adjustments: target.adjustments,
        transform: target.transform,
        layers: target.layers,
        activePresetId: target.activePresetId,
        past: s.past.slice(0, index),
        future: [...skipped, current, ...s.future].slice(0, MAX_HISTORY),
      });
    },

    resetAll: () =>
      set({
        past: pushHistory(),
        future: [],
        adjustments: createDefaultAdjustments(),
        activePresetId: 'original',
        transform: { ...DEFAULT_TRANSFORM, crop: { ...DEFAULT_TRANSFORM.crop } },
        layers: createBaseLayers(),
        activeLayerId: 'layer-base-image',
      }),
  };
});
