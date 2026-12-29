import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { CanvasWorkspace } from './components/CanvasWorkspace';
import { LeftToolbar } from './components/LeftToolbar';
import { TopBar } from './components/TopBar';
import { WelcomeDropzone } from './components/WelcomeDropzone';
import { RightPanel } from './components/panels/RightPanel';

const ExportModal = lazy(() =>
  import('./components/ExportModal').then((m) => ({ default: m.ExportModal }))
);
const BatchExportModal = lazy(() =>
  import('./components/BatchExportModal').then((m) => ({ default: m.BatchExportModal }))
);
import { useEditorStore } from './store/useEditorStore';
import { ToolId } from './types/editor';
import { createSampleImageDataUrl } from './utils/sampleImages';
import {
  clearDraft,
  loadCustomLuts,
  loadCustomPresets,
  loadDraft,
  SavedDraft,
  saveDraft,
} from './utils/storage';
import { LutPreset } from './constants/luts';

export function App() {
  const {
    imageSrc,
    imageName,
    naturalWidth,
    naturalHeight,
    adjustments,
    activePresetId,
    presetIntensity,
    transform,
    layers,
    activeTool,
    setActiveTool,
    loadImage,
    restoreDraft,
    setCustomPresets,
    setCustomLuts,
    undo,
    redo,
  } = useEditorStore();
  const [sourceImage, setSourceImage] = useState<HTMLImageElement | null>(null);
  const [mobileSheetOpen, setMobileSheetOpen] = useState(true);
  const [savedDraft, setSavedDraft] = useState<SavedDraft | null>(null);

  // Nạp preset & LUT tùy chỉnh + kiểm tra bản nháp đang làm dở trong IndexedDB
  useEffect(() => {
    loadCustomPresets().then((presets) => {
      if (presets.length > 0) setCustomPresets(presets);
    });
    loadCustomLuts<LutPreset>().then((luts) => {
      if (luts.length > 0) setCustomLuts(luts);
    });
    loadDraft().then((draft) => {
      if (draft?.imageSrc) setSavedDraft(draft);
    });
  }, [setCustomPresets, setCustomLuts]);

  // Tự động lưu bản nháp vào IndexedDB sau 800ms khi chỉnh sửa
  useEffect(() => {
    if (!imageSrc) return;
    const timer = window.setTimeout(() => {
      saveDraft({
        imageSrc,
        imageName,
        naturalWidth,
        naturalHeight,
        adjustments,
        activePresetId,
        presetIntensity,
        transform,
        layers,
        savedAt: Date.now(),
      });
    }, 800);
    return () => window.clearTimeout(timer);
  }, [
    imageSrc,
    imageName,
    naturalWidth,
    naturalHeight,
    adjustments,
    activePresetId,
    presetIntensity,
    transform,
    layers,
  ]);

  const handleResumeDraft = useCallback(() => {
    if (!savedDraft) return;
    const img = new Image();
    img.onload = () => {
      setSourceImage(img);
      restoreDraft(savedDraft);
      setSavedDraft(null);
    };
    img.src = savedDraft.imageSrc;
  }, [savedDraft, restoreDraft]);

  const handleDiscardDraft = useCallback(() => {
    clearDraft();
    setSavedDraft(null);
  }, []);

  const handleSelectToolMobile = useCallback(
    (tool: ToolId) => {
      if (tool === activeTool) {
        setMobileSheetOpen((prev) => !prev);
      } else {
        setActiveTool(tool);
        setMobileSheetOpen(true);
      }
    },
    [activeTool, setActiveTool]
  );

  const loadFromUrl = useCallback(
    (url: string, name: string) => {
      const img = new Image();
      img.onload = () => {
        setSourceImage(img);
        loadImage(url, name, img.naturalWidth, img.naturalHeight);
      };
      img.src = url;
    },
    [loadImage]
  );

  const handleFileSelected = useCallback(
    (file: File) => {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          loadFromUrl(reader.result, file.name);
        }
      };
      reader.readAsDataURL(file);
    },
    [loadFromUrl]
  );

  const handleLoadSample = useCallback(
    (variant: 'sunset' | 'studio') => {
      const dataUrl = createSampleImageDataUrl(variant);
      const name = variant === 'sunset' ? 'hoang-hon-mau' : 'studio-hinh-hoc';
      loadFromUrl(dataUrl, name);
    },
    [loadFromUrl]
  );

  // Phím tắt toàn cục: Ctrl+Z, Ctrl+Y, \, [, ], +, -, 0, và Ctrl+V dán ảnh từ clipboard
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.tagName === 'SELECT';
      if (isTyping) return;

      const s = useEditorStore.getState();

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        redo();
      } else if (e.key === '\\') {
        e.preventDefault();
        s.setIsComparing(!s.isComparing);
      } else if (e.key === '[') {
        if (s.activeTool === 'brush') {
          s.updateBrushSettings({ size: Math.max(2, s.brushSettings.size - 6) });
        } else if (s.activeTool === 'mask') {
          s.updateMaskBrushSettings({ size: Math.max(8, s.maskBrushSettings.size - 8) });
        } else if (s.activeTool === 'ai') {
          s.setInpaintBrushSize(Math.max(8, s.inpaintBrushSize - 8));
        }
      } else if (e.key === ']') {
        if (s.activeTool === 'brush') {
          s.updateBrushSettings({ size: Math.min(120, s.brushSettings.size + 6) });
        } else if (s.activeTool === 'mask') {
          s.updateMaskBrushSettings({ size: Math.min(220, s.maskBrushSettings.size + 8) });
        } else if (s.activeTool === 'ai') {
          s.setInpaintBrushSize(Math.min(160, s.inpaintBrushSize + 8));
        }
      } else if (e.key === '=' || e.key === '+') {
        s.setZoom(Number((s.zoom + 0.15).toFixed(2)));
      } else if (e.key === '-') {
        s.setZoom(Number((s.zoom - 0.15).toFixed(2)));
      } else if (e.key === '0') {
        s.setZoom(1);
      }
    };

    const onPaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of items) {
        if (item.type.startsWith('image/')) {
          const file = item.getAsFile();
          if (file) {
            handleFileSelected(file);
            break;
          }
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('paste', onPaste);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('paste', onPaste);
    };
  }, [undo, redo, handleFileSelected]);

  return (
    <div className="h-[100dvh] w-screen flex flex-col bg-[#121318] text-slate-100 overflow-hidden">
      <TopBar onFileSelected={handleFileSelected} />

      {!imageSrc ? (
        <WelcomeDropzone
          onFileSelected={handleFileSelected}
          onLoadSample={handleLoadSample}
          savedDraft={savedDraft}
          onResumeDraft={handleResumeDraft}
          onDiscardDraft={handleDiscardDraft}
        />
      ) : (
        <div className="flex-1 flex flex-col md:flex-row min-h-0 overflow-hidden">
          <LeftToolbar
            mobileSheetOpen={mobileSheetOpen}
            onSelectToolMobile={handleSelectToolMobile}
          />
          <CanvasWorkspace sourceImage={sourceImage} />
          <RightPanel
            mobileOpen={mobileSheetOpen}
            onCloseMobile={() => setMobileSheetOpen(false)}
          />
        </div>
      )}

      <Suspense fallback={null}>
        <ExportModal sourceImage={sourceImage} />
        <BatchExportModal />
      </Suspense>
    </div>
  );
}

export default App;
