import React, { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Eraser,
  Loader2,
  Scissors,
  Sparkles,
  Wand2,
  ZoomIn,
} from 'lucide-react';
import { useEditorStore } from '../../store/useEditorStore';
import {
  AiProgress,
  runBackgroundRemoval,
  runEnhanceOrUpscale,
  runObjectInpainting,
} from '../../utils/aiTools';
import { preloadOverlayImage } from '../../utils/canvasEngine';
import { SliderRow } from './SliderRow';

export const AiPanel: React.FC = () => {
  const {
    imageSrc,
    layers,
    aiSubMode,
    inpaintBrushSize,
    inpaintStrokes,
    setAiSubMode,
    setInpaintBrushSize,
    clearInpaintStrokes,
    applyAiResultToBaseImage,
  } = useEditorStore();

  const [isBusy, setIsBusy] = useState(false);
  const [progress, setProgress] = useState<AiProgress | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [sharpenStrength, setSharpenStrength] = useState(65);

  const baseLayer = layers.find((l) => l.type === 'image');
  const currentWorkingSrc = baseLayer?.customSrc ?? imageSrc;

  const handleRemoveBackground = async () => {
    if (!currentWorkingSrc || isBusy) return;
    setIsBusy(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const resultUrl = await runBackgroundRemoval(currentWorkingSrc, setProgress);
      await preloadOverlayImage(resultUrl);
      applyAiResultToBaseImage(resultUrl);
      setStatusMessage('Đã tách nền thành công! Xuất file PNG để giữ nền trong suốt.');
    } catch (err) {
      console.error(err);
      setErrorMessage(
        'Không thể chạy mô hình tách nền AI. Hãy kiểm tra kết nối mạng ở lần tải model đầu tiên rồi thử lại.'
      );
    } finally {
      setIsBusy(false);
      setProgress(null);
    }
  };

  const handleInpaint = async () => {
    if (!currentWorkingSrc || inpaintStrokes.length === 0 || isBusy) return;
    setIsBusy(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const resultUrl = await runObjectInpainting(
        currentWorkingSrc,
        inpaintStrokes,
        setProgress
      );
      await preloadOverlayImage(resultUrl);
      applyAiResultToBaseImage(resultUrl);
      setStatusMessage('Đã xóa vật thể và tái tạo nền thành công!');
    } catch (err) {
      console.error(err);
      setErrorMessage('Có lỗi khi xóa vật thể. Vui lòng thử lại.');
    } finally {
      setIsBusy(false);
      setProgress(null);
    }
  };

  const handleEnhance = async (mode: 'sharpen' | 'upscale2x') => {
    if (!currentWorkingSrc || isBusy) return;
    setIsBusy(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const res = await runEnhanceOrUpscale(
        currentWorkingSrc,
        mode,
        sharpenStrength,
        setProgress
      );
      await preloadOverlayImage(res.dataUrl);
      applyAiResultToBaseImage(res.dataUrl, res.width, res.height);
      setStatusMessage(
        mode === 'upscale2x'
          ? `Đã tăng độ phân giải lên ${res.width} × ${res.height} px!`
          : 'Đã tăng độ sắc nét chi tiết thành công!'
      );
    } catch (err) {
      console.error(err);
      setErrorMessage('Có lỗi khi xử lý làm nét ảnh. Vui lòng thử lại.');
    } finally {
      setIsBusy(false);
      setProgress(null);
    }
  };

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-sm font-semibold text-white">Công cụ nâng cao & AI</h2>
        <p className="text-[11px] text-slate-400 mt-0.5">
          Xử lý trực tiếp trên trình duyệt — Nhấn Ctrl + Z để hoàn tác bất cứ lúc nào
        </p>
      </div>

      {/* 3 Tab chọn nhanh */}
      <div className="grid grid-cols-3 gap-1.5 bg-[#12141c] p-1 rounded-xl border border-white/8">
        {[
          { id: 'bg' as const, label: 'Tách nền AI', icon: Scissors },
          { id: 'inpaint' as const, label: 'Xóa chi tiết', icon: Wand2 },
          { id: 'enhance' as const, label: 'Làm nét 2x', icon: Sparkles },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = aiSubMode === tab.id;
          return (
            <button
              key={tab.id}
              disabled={isBusy}
              onClick={() => {
                setAiSubMode(tab.id);
                setErrorMessage(null);
              }}
              className={`py-2 px-1.5 rounded-lg text-[11px] font-medium flex flex-col items-center gap-1 transition cursor-pointer disabled:opacity-50 ${
                active
                  ? 'bg-indigo-500/25 text-indigo-200 ring-1 ring-indigo-400/50'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-white/5'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Thanh tiến trình khi đang xử lý */}
      {isBusy && progress && (
        <div className="p-3 rounded-xl bg-indigo-500/12 border border-indigo-400/30 space-y-2">
          <div className="flex items-center gap-2 text-xs text-indigo-200 font-medium">
            <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
            <span className="leading-snug">{progress.message}</span>
          </div>
          <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
            <div
              className="h-full bg-indigo-400 transition-all duration-200"
              style={{ width: `${progress.percent}%` }}
            />
          </div>
        </div>
      )}

      {/* Thông báo thành công */}
      {statusMessage && !isBusy && (
        <div className="p-3 rounded-xl bg-emerald-500/12 border border-emerald-400/30 flex items-start gap-2 text-[11px] text-emerald-200">
          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-400" />
          <span>{statusMessage}</span>
        </div>
      )}

      {/* Thông báo lỗi */}
      {errorMessage && !isBusy && (
        <div className="p-3 rounded-xl bg-rose-500/12 border border-rose-400/30 flex items-start gap-2 text-[11px] text-rose-200">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-400" />
          <span>{errorMessage}</span>
        </div>
      )}

      {/* TAB 1: TÁCH NỀN 1 CHẠM */}
      {aiSubMode === 'bg' && (
        <div className="p-3.5 rounded-xl bg-[#1e212b] border border-white/10 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-white">Tách nền AI tự động</span>
            <span className="text-[10px] px-2 py-0.5 rounded-full bg-violet-500/20 text-violet-300 font-medium">
              ONNX Local
            </span>
          </div>
          <p className="text-[11px] text-slate-400 leading-relaxed">
            AI tự nhận diện chủ thể và xóa sạch phông nền thành trong suốt. Lần dùng đầu tiên sẽ tải mô hình AI một lần và lưu đệm trên trình duyệt.
          </p>
          <button
            disabled={isBusy}
            onClick={handleRemoveBackground}
            className="w-full py-2.5 rounded-xl bg-gradient-to-r from-indigo-500 to-violet-500 hover:from-indigo-400 hover:to-violet-400 text-white text-xs font-semibold flex items-center justify-center gap-2 shadow-md shadow-indigo-500/25 transition cursor-pointer disabled:opacity-50"
          >
            {isBusy ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Scissors className="w-4 h-4" />
            )}
            <span>{isBusy ? 'Đang tách nền...' : 'Tách nền 1 chạm'}</span>
          </button>
        </div>
      )}

      {/* TAB 2: XÓA CHI TIẾT NHỎ */}
      {aiSubMode === 'inpaint' && (
        <div className="p-3.5 rounded-xl bg-[#1e212b] border border-white/10 space-y-3.5">
          <div>
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-white">Xóa chi tiết nhỏ</span>
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-white/10 text-slate-300 font-medium">
                Xử lý nhanh
              </span>
            </div>
            <p className="text-[11px] text-slate-400 mt-1 leading-relaxed">
              Tô đỏ lên vết bụi, dây điện, chữ hoặc vật nhỏ trên nền đơn giản. Thuật toán hòa màu từ vùng xung quanh chạy tức thì.
            </p>
          </div>

          <SliderRow
            label="Kích thước cọ tô xóa"
            value={inpaintBrushSize}
            min={8}
            max={160}
            defaultValue={42}
            unit="px"
            onChange={(v) => setInpaintBrushSize(v)}
          />

          <div className="grid grid-cols-2 gap-2">
            <button
              disabled={isBusy || inpaintStrokes.length === 0}
              onClick={clearInpaintStrokes}
              className="py-2 rounded-xl bg-white/6 hover:bg-white/12 text-xs font-medium text-slate-300 flex items-center justify-center gap-1.5 transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <Eraser className="w-3.5 h-3.5" />
              <span>Tô lại</span>
            </button>
            <button
              disabled={isBusy || inpaintStrokes.length === 0}
              onClick={handleInpaint}
              className="py-2 rounded-xl bg-rose-500 hover:bg-rose-400 text-white text-xs font-semibold flex items-center justify-center gap-1.5 shadow-md shadow-rose-500/20 transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <Wand2 className="w-3.5 h-3.5" />
              <span>Xóa vùng tô</span>
            </button>
          </div>
        </div>
      )}

      {/* TAB 3: LÀM NÉT + PHÓNG TO 2X */}
      {aiSubMode === 'enhance' && (
        <div className="p-3.5 rounded-xl bg-[#1e212b] border border-white/10 space-y-3.5">
          <div>
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-white">
                Làm nét + Phóng to 2x
              </span>
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-white/10 text-slate-300 font-medium">
                Tăng nét
              </span>
            </div>
            <p className="text-[11px] text-slate-400 mt-1 leading-relaxed">
              Tăng độ sắc nét bảo vệ biên cạnh để hạn chế nhiễu hạt, hoặc phóng to kích thước ảnh gấp 2 lần kèm làm nét.
            </p>
          </div>

          <SliderRow
            label="Mức độ sắc nét"
            value={sharpenStrength}
            min={15}
            max={100}
            defaultValue={65}
            unit="%"
            onChange={(v) => setSharpenStrength(v)}
          />

          <div className="space-y-2">
            <button
              disabled={isBusy}
              onClick={() => handleEnhance('sharpen')}
              className="w-full py-2.5 rounded-xl bg-indigo-500 hover:bg-indigo-400 text-white text-xs font-semibold flex items-center justify-center gap-2 shadow-md shadow-indigo-500/20 transition cursor-pointer disabled:opacity-50"
            >
              <Sparkles className="w-4 h-4" />
              <span>Làm nét chi tiết</span>
            </button>

            <button
              disabled={isBusy}
              onClick={() => handleEnhance('upscale2x')}
              className="w-full py-2.5 rounded-xl bg-white/8 hover:bg-white/14 border border-white/12 text-slate-100 text-xs font-semibold flex items-center justify-center gap-2 transition cursor-pointer disabled:opacity-50"
            >
              <ZoomIn className="w-4 h-4 text-amber-400" />
              <span>Tăng độ phân giải 2x (Upscale)</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
