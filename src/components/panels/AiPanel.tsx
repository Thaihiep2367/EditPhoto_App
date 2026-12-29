import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Cpu,
  Eraser,
  FolderUp,
  ImagePlus,
  Loader2,
  Scissors,
  Server,
  Sparkles,
  Wand2,
  ZoomIn,
} from 'lucide-react';
import { useEditorStore } from '../../store/useEditorStore';
import {
  BgReplaceMode,
  composeCutoutWithBackground,
  STUDIO_BG_PRESETS,
} from '../../utils/bgComposer';
import {
  isOnnxModelCached,
  OnnxModelId,
  runLamaInpaintingOnnx,
  runSuperResOnnx,
  saveLocalOnnxModel,
} from '../../utils/aiOnnxEngine';
import {
  AiServerHealth,
  checkAiServerHealth,
  getSavedAiServerUrl,
  runServerInpaint,
  runServerUpscale,
  saveAiServerUrl,
} from '../../utils/aiServerClient';
import {
  AiProgress,
  runBackgroundRemoval,
  runEnhanceOrUpscale,
  runObjectInpainting,
} from '../../utils/aiTools';
import { preloadOverlayImage } from '../../utils/canvasEngine';
import { SliderRow } from './SliderRow';

type ComputeBackend = 'browser' | 'server';
type InpaintEngine = 'fast' | 'lama-onnx';

export const AiPanel: React.FC = () => {
  const onnxInputRef = useRef<HTMLInputElement>(null);
  const bgImgInputRef = useRef<HTMLInputElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const [onnxUploadTarget, setOnnxUploadTarget] = useState<OnnxModelId>('lama');
  const [cutoutData, setCutoutData] = useState<{ cutoutSrc: string; origSrc: string } | null>(null);
  const [bokehBlur, setBokehBlur] = useState(14);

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

  const [backend, setBackend] = useState<ComputeBackend>('browser');
  const [inpaintEngine, setInpaintEngine] = useState<InpaintEngine>('lama-onnx');
  const [serverUrl, setServerUrl] = useState(() => getSavedAiServerUrl());
  const [serverHealth, setServerHealth] = useState<AiServerHealth | null>(null);
  const [checkingServer, setCheckingServer] = useState(false);

  const [lamaCached, setLamaCached] = useState(false);
  const [upscaleCached, setUpscaleCached] = useState(false);

  const [isBusy, setIsBusy] = useState(false);
  const [progress, setProgress] = useState<AiProgress | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [sharpenStrength, setSharpenStrength] = useState(65);

  useEffect(() => {
    isOnnxModelCached('lama').then(setLamaCached);
    isOnnxModelCached('upscale').then(setUpscaleCached);
  }, []);

  const baseLayer = layers.find((l) => l.type === 'image');
  const currentWorkingSrc = baseLayer?.customSrc ?? imageSrc;

  const handleCheckServer = async () => {
    setCheckingServer(true);
    saveAiServerUrl(serverUrl);
    const res = await checkAiServerHealth(serverUrl);
    setServerHealth(res);
    setCheckingServer(false);
  };

  const handleUploadOnnxFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const buf = await file.arrayBuffer();
      await saveLocalOnnxModel(onnxUploadTarget, buf);
      if (onnxUploadTarget === 'lama') setLamaCached(true);
      else setUpscaleCached(true);
      setStatusMessage(`Đã nạp model "${file.name}" vào bộ nhớ đệm trình duyệt!`);
    } catch {
      setErrorMessage('Không thể lưu file .onnx vào bộ nhớ đệm trình duyệt.');
    }
    e.target.value = '';
  };

  const handleRemoveBackground = async () => {
    if (!currentWorkingSrc || isBusy) return;
    setIsBusy(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const resultUrl = await runBackgroundRemoval(currentWorkingSrc, setProgress);
      await preloadOverlayImage(resultUrl);
      setCutoutData({ cutoutSrc: resultUrl, origSrc: currentWorkingSrc });
      applyAiResultToBaseImage(resultUrl);
      setStatusMessage(
        'Đã tách nền AI thành công! Bạn có thể chọn Xóa phông DSLR hoặc Đổi phông nền ngay bên dưới.'
      );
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

  const handleApplyBgMode = async (mode: BgReplaceMode) => {
    if (!cutoutData) return;
    const composed = await composeCutoutWithBackground(cutoutData.cutoutSrc, mode);
    await preloadOverlayImage(composed);
    applyAiResultToBaseImage(composed);
  };

  const handlePickBgImage = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !cutoutData) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        handleApplyBgMode({ type: 'image', bgSrc: reader.result });
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleCancelBusy = () => {
    abortRef.current?.abort();
    abortRef.current = null;
  };

  const handleInpaint = async () => {
    if (!currentWorkingSrc || inpaintStrokes.length === 0 || isBusy) return;
    const controller = new AbortController();
    abortRef.current = controller;
    setIsBusy(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      let resultUrl: string;
      if (backend === 'server') {
        saveAiServerUrl(serverUrl);
        resultUrl = await runServerInpaint(
          serverUrl,
          currentWorkingSrc,
          inpaintStrokes,
          setProgress
        );
      } else if (inpaintEngine === 'lama-onnx') {
        resultUrl = await runLamaInpaintingOnnx(
          currentWorkingSrc,
          inpaintStrokes,
          setProgress,
          controller.signal
        );
        setLamaCached(true);
      } else {
        resultUrl = await runObjectInpainting(
          currentWorkingSrc,
          inpaintStrokes,
          setProgress
        );
      }
      await preloadOverlayImage(resultUrl);
      applyAiResultToBaseImage(resultUrl);
      setStatusMessage(
        backend === 'server'
          ? 'Máy chủ AI LaMa đã xóa vật thể thành công!'
          : inpaintEngine === 'lama-onnx'
            ? 'AI LaMa (ONNX) đã xóa vật thể thành công!'
            : 'Đã xóa chi tiết nhỏ thành công!'
      );
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        setStatusMessage('Đã hủy tác vụ AI.');
      } else {
        console.error(err);
        setErrorMessage(
          err instanceof Error
            ? err.message
            : 'Có lỗi khi xóa vật thể. Bạn có thể thử chế độ Nhanh hoặc kiểm tra máy chủ AI.'
        );
      }
    } finally {
      abortRef.current = null;
      setIsBusy(false);
      setProgress(null);
    }
  };

  const handleEnhance = async (mode: 'sharpen' | 'upscale2x' | 'onnx-2x' | 'server-2x' | 'server-4x') => {
    if (!currentWorkingSrc || isBusy) return;
    const controller = new AbortController();
    abortRef.current = controller;
    setIsBusy(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      let res: { dataUrl: string; width: number; height: number };
      if (mode === 'onnx-2x') {
        res = await runSuperResOnnx(currentWorkingSrc, 2, setProgress, controller.signal);
        setUpscaleCached(true);
      } else if (mode === 'server-2x' || mode === 'server-4x') {
        saveAiServerUrl(serverUrl);
        res = await runServerUpscale(
          serverUrl,
          currentWorkingSrc,
          mode === 'server-4x' ? 4 : 2,
          setProgress
        );
      } else {
        res = await runEnhanceOrUpscale(
          currentWorkingSrc,
          mode,
          sharpenStrength,
          setProgress
        );
      }
      await preloadOverlayImage(res.dataUrl);
      applyAiResultToBaseImage(res.dataUrl, res.width, res.height);
      setStatusMessage(
        mode === 'sharpen'
          ? 'Đã tăng độ sắc nét chi tiết thành công!'
          : `Đã tăng độ phân giải lên ${res.width} × ${res.height} px!`
      );
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        setStatusMessage('Đã hủy tác vụ AI.');
      } else {
        console.error(err);
        setErrorMessage(
          err instanceof Error
            ? err.message
            : 'Có lỗi khi xử lý làm nét/phóng to ảnh. Vui lòng thử lại.'
        );
      }
    } finally {
      abortRef.current = null;
      setIsBusy(false);
      setProgress(null);
    }
  };

  return (
    <div className="space-y-4">
      <input
        ref={onnxInputRef}
        type="file"
        accept=".onnx"
        onChange={handleUploadOnnxFile}
        className="hidden"
      />
      <input
        ref={bgImgInputRef}
        type="file"
        accept="image/*"
        onChange={handlePickBgImage}
        className="hidden"
      />

      <div>
        <h2 className="text-sm font-semibold text-white">Công cụ nâng cao & AI</h2>
        <p className="text-[11px] text-slate-400 mt-0.5">
          Chạy AI miễn phí trong trình duyệt hoặc nối Máy chủ GPU
        </p>
      </div>

      {/* Bộ chọn nơi chạy AI (Hybrid: Trình duyệt / Máy chủ GPU) */}
      <div className="grid grid-cols-2 gap-1.5 bg-[#12141c] p-1 rounded-xl border border-white/8">
        <button
          disabled={isBusy}
          onClick={() => setBackend('browser')}
          className={`py-1.5 px-2 rounded-lg text-[11px] font-medium flex items-center justify-center gap-1.5 transition cursor-pointer ${
            backend === 'browser'
              ? 'bg-indigo-500/25 text-indigo-200 ring-1 ring-indigo-400/50'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <Cpu className="w-3.5 h-3.5" />
          <span>Trình duyệt</span>
        </button>
        <button
          disabled={isBusy}
          onClick={() => setBackend('server')}
          className={`py-1.5 px-2 rounded-lg text-[11px] font-medium flex items-center justify-center gap-1.5 transition cursor-pointer ${
            backend === 'server'
              ? 'bg-emerald-500/20 text-emerald-200 ring-1 ring-emerald-400/50'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <Server className="w-3.5 h-3.5" />
          <span>Máy chủ GPU</span>
        </button>
      </div>

      {/* Cấu hình Máy chủ AI khi chọn chế độ Máy chủ GPU */}
      {backend === 'server' && (
        <div className="p-3 rounded-xl bg-[#1e212b] border border-white/10 space-y-2">
          <div className="text-[11px] text-slate-300 font-medium">
            Địa chỉ Backend Python (thư mục <code className="text-indigo-300">ai-server/</code>)
          </div>
          <div className="flex gap-1.5">
            <input
              type="text"
              value={serverUrl}
              onChange={(e) => setServerUrl(e.target.value)}
              placeholder="http://localhost:8000"
              className="flex-1 min-w-0 rounded-lg bg-[#12141c] border border-white/12 px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-emerald-400"
            />
            <button
              disabled={checkingServer}
              onClick={handleCheckServer}
              className="px-2.5 py-1.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/40 text-[11px] font-medium text-emerald-200 cursor-pointer shrink-0"
            >
              {checkingServer ? '...' : 'Kiểm tra'}
            </button>
          </div>
          {serverHealth && (
            <div
              className={`text-[10.5px] flex items-center gap-1.5 ${
                serverHealth.ok ? 'text-emerald-300' : 'text-rose-300'
              }`}
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  serverHealth.ok ? 'bg-emerald-400' : 'bg-rose-400'
                }`}
              />
              <span>
                {serverHealth.ok
                  ? `Đã kết nối · ${serverHealth.device} · LaMa: ${serverHealth.lama ? 'Sẵn sàng' : 'Chưa cài'}`
                  : serverHealth.error}
              </span>
            </div>
          )}
        </div>
      )}

      {/* 3 Tab tính năng */}
      <div className="grid grid-cols-3 gap-1.5 bg-[#12141c] p-1 rounded-xl border border-white/8">
        {[
          { id: 'bg' as const, label: 'Tách nền AI', icon: Scissors },
          { id: 'inpaint' as const, label: 'Xóa vật thể', icon: Wand2 },
          { id: 'enhance' as const, label: 'Làm nét', icon: Sparkles },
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

      {/* Thanh tiến trình + nút Hủy */}
      {isBusy && progress && (
        <div className="p-3 rounded-xl bg-indigo-500/12 border border-indigo-400/30 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs text-indigo-200 font-medium min-w-0">
              <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
              <span className="leading-snug truncate">{progress.message}</span>
            </div>
            {abortRef.current && (
              <button
                type="button"
                onClick={handleCancelBusy}
                className="shrink-0 px-2 py-0.5 rounded bg-rose-500/20 hover:bg-rose-500/35 text-[10.5px] font-medium text-rose-200 cursor-pointer"
              >
                Hủy
              </button>
            )}
          </div>
          <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
            <div
              className="h-full bg-indigo-400 transition-all duration-200"
              style={{ width: `${progress.percent}%` }}
            />
          </div>
        </div>
      )}

      {statusMessage && !isBusy && (
        <div className="p-3 rounded-xl bg-emerald-500/12 border border-emerald-400/30 flex items-start gap-2 text-[11px] text-emerald-200">
          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-400" />
          <span>{statusMessage}</span>
        </div>
      )}

      {errorMessage && !isBusy && (
        <div className="p-3 rounded-xl bg-rose-500/12 border border-rose-400/30 flex items-start gap-2 text-[11px] text-rose-200">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-400" />
          <span>{errorMessage}</span>
        </div>
      )}

      {/* TAB 1: TÁCH NỀN AI */}
      {aiSubMode === 'bg' && (
        <div className="p-3.5 rounded-xl bg-[#1e212b] border border-white/10 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-white">Tách nền AI tự động</span>
            <span className="text-[10px] px-2 py-0.5 rounded-full bg-violet-500/20 text-violet-300 font-medium">
              AI ONNX
            </span>
          </div>
          <p className="text-[11px] text-slate-400 leading-relaxed">
            AI tự nhận diện chủ thể và xóa sạch phông nền thành trong suốt ngay trên trình duyệt.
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

          {/* Hậu kỳ sau tách nền: Xóa phông DSLR, Đổi nền Studio hoặc Ghép ảnh nền */}
          {cutoutData && !isBusy && (
            <div className="pt-3 border-t border-white/10 space-y-3">
              <div className="text-[11px] font-semibold text-indigo-200">
                Xóa phông DSLR & Đổi phông nền
              </div>

              {/* Xóa phông mờ DSLR */}
              <div className="p-2.5 rounded-xl bg-[#14161e] border border-white/8 space-y-2">
                <SliderRow
                  label="Xóa phông nền mờ (DSLR Bokeh)"
                  value={bokehBlur}
                  min={4}
                  max={45}
                  defaultValue={14}
                  unit="px"
                  onChange={(v) => {
                    setBokehBlur(v);
                    handleApplyBgMode({
                      type: 'blur',
                      origSrc: cutoutData.origSrc,
                      blurPx: v,
                    });
                  }}
                />
                <button
                  type="button"
                  onClick={() =>
                    handleApplyBgMode({
                      type: 'blur',
                      origSrc: cutoutData.origSrc,
                      blurPx: bokehBlur,
                    })
                  }
                  className="w-full py-1.5 rounded-lg bg-indigo-500/20 hover:bg-indigo-500/30 text-[11px] font-medium text-indigo-200 cursor-pointer"
                >
                  Áp dụng Xóa phông mờ
                </button>
              </div>

              {/* Nền Studio màu trơn & Gradient */}
              <div className="space-y-1.5">
                <span className="text-[11px] text-slate-400">Nền Studio / Ảnh thẻ:</span>
                <div className="grid grid-cols-4 gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleApplyBgMode({ type: 'transparent' })}
                    className="py-1.5 rounded-lg border border-white/15 checkerboard-bg text-[10px] font-semibold text-white cursor-pointer"
                  >
                    Trong suốt
                  </button>
                  {STUDIO_BG_PRESETS.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() =>
                        handleApplyBgMode(
                          p.type === 'solid'
                            ? { type: 'solid', color: p.color }
                            : { type: 'gradient', from: p.from, to: p.to }
                        )
                      }
                      style={{
                        background:
                          p.type === 'solid'
                            ? p.color
                            : `linear-gradient(135deg, ${p.from}, ${p.to})`,
                      }}
                      className="py-1.5 rounded-lg border border-white/20 text-[10px] font-semibold text-white drop-shadow cursor-pointer"
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="button"
                onClick={() => bgImgInputRef.current?.click()}
                className="w-full py-2 rounded-xl bg-white/8 hover:bg-white/14 border border-white/12 text-xs font-medium text-slate-200 flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <ImagePlus className="w-3.5 h-3.5 text-emerald-400" />
                <span>Chọn ảnh nền mới từ máy</span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: XÓA VẬT THỂ (NHANH / AI LAMA ONNX / SERVER GPU) */}
      {aiSubMode === 'inpaint' && (
        <div className="p-3.5 rounded-xl bg-[#1e212b] border border-white/10 space-y-3.5">
          {backend === 'browser' && (
            <div className="grid grid-cols-2 gap-1.5">
              <button
                onClick={() => setInpaintEngine('lama-onnx')}
                className={`p-2 rounded-lg border text-left transition cursor-pointer ${
                  inpaintEngine === 'lama-onnx'
                    ? 'bg-violet-500/20 border-violet-400 text-white'
                    : 'bg-[#14161e] border-white/10 text-slate-300'
                }`}
              >
                <div className="text-[11px] font-semibold">AI LaMa (ONNX)</div>
                <div className="text-[9.5px] text-slate-400">
                  {lamaCached ? 'Đã tải sẵn (Offline)' : 'Xóa người/vật lớn (~200MB)'}
                </div>
              </button>
              <button
                onClick={() => setInpaintEngine('fast')}
                className={`p-2 rounded-lg border text-left transition cursor-pointer ${
                  inpaintEngine === 'fast'
                    ? 'bg-indigo-500/20 border-indigo-400 text-white'
                    : 'bg-[#14161e] border-white/10 text-slate-300'
                }`}
              >
                <div className="text-[11px] font-semibold">Nhanh (Tức thì)</div>
                <div className="text-[9.5px] text-slate-400">Vết bụi, dây điện nhỏ</div>
              </button>
            </div>
          )}

          <p className="text-[11px] text-slate-400 leading-relaxed">
            Tô đỏ trực tiếp lên vật thể cần xóa trên ảnh rồi nhấn <strong className="text-slate-200">Xóa vùng tô</strong>.
          </p>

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

          {backend === 'browser' && inpaintEngine === 'lama-onnx' && (
            <button
              type="button"
              disabled={isBusy}
              onClick={() => {
                setOnnxUploadTarget('lama');
                onnxInputRef.current?.click();
              }}
              className="w-full py-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-[10.5px] text-slate-400 hover:text-slate-200 flex items-center justify-center gap-1.5 transition cursor-pointer"
            >
              <FolderUp className="w-3.5 h-3.5" />
              <span>Nạp file lama_fp32.onnx từ máy tính (nếu tải sẵn)</span>
            </button>
          )}
        </div>
      )}

      {/* TAB 3: LÀM NÉT & PHÓNG TO (NHANH / AI SUPER-RES ONNX / SERVER GPU) */}
      {aiSubMode === 'enhance' && (
        <div className="p-3.5 rounded-xl bg-[#1e212b] border border-white/10 space-y-3.5">
          <div>
            <div className="text-xs font-semibold text-white">
              Làm nét & Tăng độ phân giải
            </div>
            <p className="text-[11px] text-slate-400 mt-1 leading-relaxed">
              {backend === 'server'
                ? 'Gửi ảnh lên Máy chủ AI để phóng to 2x hoặc 4x tốc độ cao.'
                : 'Chọn tăng nét tức thì hoặc chạy AI Real-ESRGAN (ONNX) tái tạo chi tiết thật.'}
            </p>
          </div>

          {backend === 'browser' ? (
            <>
              <SliderRow
                label="Mức độ sắc nét nhanh"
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
                  onClick={() => handleEnhance('onnx-2x')}
                  className="w-full py-2.5 rounded-xl bg-gradient-to-r from-violet-500 to-indigo-500 hover:from-violet-400 hover:to-indigo-400 text-white text-xs font-semibold flex items-center justify-center gap-2 shadow-md shadow-indigo-500/20 transition cursor-pointer disabled:opacity-50"
                >
                  <ZoomIn className="w-4 h-4" />
                  <span>
                    AI Real-ESRGAN 2x {upscaleCached ? '(Đã tải)' : '(~4.6 MB)'}
                  </span>
                </button>

                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    disabled={isBusy}
                    onClick={() => handleEnhance('sharpen')}
                    className="py-2 rounded-xl bg-white/8 hover:bg-white/14 border border-white/10 text-slate-100 text-[11px] font-medium flex items-center justify-center gap-1 transition cursor-pointer disabled:opacity-50"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-indigo-400" />
                    <span>Làm nét nhanh</span>
                  </button>
                  <button
                    disabled={isBusy}
                    onClick={() => handleEnhance('upscale2x')}
                    className="py-2 rounded-xl bg-white/8 hover:bg-white/14 border border-white/10 text-slate-100 text-[11px] font-medium flex items-center justify-center gap-1 transition cursor-pointer disabled:opacity-50"
                  >
                    <ZoomIn className="w-3.5 h-3.5 text-amber-400" />
                    <span>Phóng to nhanh 2x</span>
                  </button>
                </div>

                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => {
                    setOnnxUploadTarget('upscale');
                    onnxInputRef.current?.click();
                  }}
                  className="w-full py-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-[10.5px] text-slate-400 hover:text-slate-200 flex items-center justify-center gap-1.5 transition cursor-pointer"
                >
                  <FolderUp className="w-3.5 h-3.5" />
                  <span>Nạp file Real-ESRGAN .onnx từ máy tính</span>
                </button>
              </div>
            </>
          ) : (
            <div className="grid grid-cols-2 gap-2">
              <button
                disabled={isBusy}
                onClick={() => handleEnhance('server-2x')}
                className="py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer disabled:opacity-50"
              >
                <ZoomIn className="w-4 h-4" />
                <span>Server 2x</span>
              </button>
              <button
                disabled={isBusy}
                onClick={() => handleEnhance('server-4x')}
                className="py-2.5 rounded-xl bg-indigo-500 hover:bg-indigo-400 text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer disabled:opacity-50"
              >
                <ZoomIn className="w-4 h-4" />
                <span>Server 4x</span>
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
