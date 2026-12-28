import React, { useState } from 'react';
import {
  AlertCircle,
  Bot,
  CheckCircle2,
  Eye,
  EyeOff,
  Image as ImageIcon,
  KeyRound,
  Loader2,
  Send,
  Settings2,
  SlidersHorizontal,
  Sparkles,
} from 'lucide-react';
import { useEditorStore } from '../../store/useEditorStore';
import {
  getSavedGeminiKey,
  getSavedModels,
  listAvailableGeminiModels,
  runGeminiColorEdit,
  runGeminiImageEdit,
  saveGeminiKey,
  saveModels,
} from '../../utils/aiPromptEngine';
import { preloadOverlayImage } from '../../utils/canvasEngine';
import { runLocalPromptEdit } from '../../utils/localPromptEngine';

type PromptMode = 'color' | 'image';

const COLOR_SUGGESTIONS = [
  'Tự động cân bằng sáng, làm ảnh trong trẻo và sắc nét hơn',
  'Chỉnh màu phim Nhật Bản dịu nhẹ, giảm gắt màu xanh lá',
  'Màu hoàng hôn Đà Lạt ấm áp, thêm hạt phim nhẹ và tối 4 góc',
  'Chân dung Hàn Quốc: sáng da, mịn da nhẹ, da trắng hồng tự nhiên',
  'Màu điện ảnh Teal & Orange tương phản sâu kiểu Hollywood',
  'Cứu ảnh ngược sáng, nâng vùng tối và giữ chi tiết bầu trời',
];

const IMAGE_SUGGESTIONS = [
  'Thay bầu trời âm u thành bầu trời xanh trong có mây trắng nhẹ',
  'Đổi phông nền phía sau thành quán cà phê ánh đèn vàng ấm áp, xóa phông nhẹ',
  'Xóa người và vật thừa ở hậu cảnh cho ảnh gọn gàng tự nhiên',
  'Biến ánh sáng thành giờ vàng hoàng hôn chiếu nhẹ từ bên hông',
];

export const AiPromptPanel: React.FC = () => {
  const {
    imageSrc,
    adjustments,
    layers,
    applyAdjustmentsBatch,
    applyAiResultToBaseImage,
  } = useEditorStore();

  const [mode, setMode] = useState<PromptMode>('color');
  const [apiKey, setApiKey] = useState(() => getSavedGeminiKey());
  const [showKey, setShowKey] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(false);

  const savedModels = getSavedModels();
  const [colorModel, setColorModel] = useState(savedModels.colorModel);
  const [imageModel, setImageModel] = useState(savedModels.imageModel);
  const [availableModels, setAvailableModels] = useState<string[]>([]);
  const [loadingModels, setLoadingModels] = useState(false);

  const [prompt, setPrompt] = useState('');
  const [isRunning, setIsRunning] = useState(false);
  const [resultText, setResultText] = useState<string | null>(null);
  const [errorText, setErrorText] = useState<string | null>(null);
  const [remainingQuota, setRemainingQuota] = useState<number | null>(null);

  const handleFetchModels = async () => {
    if (!apiKey.trim()) return;
    setLoadingModels(true);
    try {
      const list = await listAvailableGeminiModels(apiKey);
      setAvailableModels(list);
      // Tự động chọn model ảnh nếu tìm thấy model có chữ image
      const imgMatch = list.find((m) => m.includes('image'));
      if (imgMatch && !list.includes(imageModel)) {
        setImageModel(imgMatch);
        saveModels(colorModel, imgMatch);
      }
    } finally {
      setLoadingModels(false);
    }
  };

  const baseLayer = layers.find((l) => l.type === 'image');
  const currentWorkingSrc = baseLayer?.customSrc ?? imageSrc;

  const handleKeyChange = (val: string) => {
    setApiKey(val);
    saveGeminiKey(val);
  };

  const handleRun = async () => {
    if (!currentWorkingSrc || !prompt.trim() || isRunning) return;

    setIsRunning(true);
    setErrorText(null);
    setResultText(null);
    if (apiKey.trim()) saveGeminiKey(apiKey);
    saveModels(colorModel, imageModel);

    try {
      if (mode === 'color') {
        const geminiRes = await runGeminiColorEdit(
          apiKey,
          currentWorkingSrc,
          prompt,
          colorModel
        );
        if (geminiRes?.remainingQuota !== undefined && geminiRes.remainingQuota !== null) {
          setRemainingQuota(geminiRes.remainingQuota);
        }
        const finalRes = geminiRes ?? runLocalPromptEdit(prompt, adjustments);
        applyAdjustmentsBatch(finalRes.adjustments);
        setResultText(finalRes.summary);
      } else {
        const res = await runGeminiImageEdit(
          apiKey,
          currentWorkingSrc,
          prompt,
          imageModel
        );
        if (res.remainingQuota !== undefined && res.remainingQuota !== null) {
          setRemainingQuota(res.remainingQuota);
        }
        await preloadOverlayImage(res.dataUrl);
        applyAiResultToBaseImage(res.dataUrl);
        setResultText(res.summary);
      }
    } catch (err) {
      console.error(err);
      if (mode === 'color') {
        // Nếu gọi Gemini lỗi (hết quota/mất mạng), tự dự phòng bằng AI cục bộ để người dùng vẫn chỉnh được ngay
        const fallback = runLocalPromptEdit(prompt, adjustments);
        applyAdjustmentsBatch(fallback.adjustments);
        setResultText(fallback.summary);
      } else {
        setErrorText(
          err instanceof Error
            ? err.message
            : 'Không gọi được Gemini API. Hãy kiểm tra lại cài đặt hoặc mạng.'
        );
      }
    } finally {
      setIsRunning(false);
    }
  };

  const suggestions = mode === 'color' ? COLOR_SUGGESTIONS : IMAGE_SUGGESTIONS;

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold text-white flex items-center gap-1.5">
            <Bot className="w-4 h-4 text-indigo-400" />
            <span>AI Chỉnh ảnh theo lệnh</span>
          </h2>
          <p className="text-[11px] text-slate-400 mt-0.5">
            Gõ yêu cầu tiếng Việt là chạy ngay — không cần đăng nhập hay API Key
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowAdvanced((v) => !v)}
          title="Tùy chọn nâng cao: nhập Gemini API Key riêng & chọn model"
          className={`p-1.5 rounded-lg border transition cursor-pointer ${
            showAdvanced
              ? 'bg-indigo-500/20 border-indigo-400 text-indigo-200'
              : 'bg-[#1e212b] border-white/10 text-slate-400 hover:text-white'
          }`}
        >
          <Settings2 className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Cài đặt Gemini API Key (Ẩn mặc định — chỉ mở khi người dùng nhấn bánh răng) */}
      {showAdvanced && (
        <div className="p-3 rounded-xl bg-[#1e212b] border border-white/10 space-y-2">
          <div className="flex items-center justify-between">
            <label className="text-[11px] font-medium text-slate-200 flex items-center gap-1.5">
              <KeyRound className="w-3.5 h-3.5 text-amber-400" />
              <span>Gemini API Key (Tùy chọn)</span>
            </label>
            <a
              href="https://aistudio.google.com/apikey"
              target="_blank"
              rel="noreferrer"
              className="text-[10.5px] text-indigo-400 hover:text-indigo-300 underline"
            >
              Lấy key miễn phí
            </a>
          </div>
          <div className="flex items-center gap-1.5">
            <input
              type={showKey ? 'text' : 'password'}
              value={apiKey}
              onChange={(e) => handleKeyChange(e.target.value)}
              placeholder="Để trống nếu dùng AI cục bộ hoặc Key server"
              className="flex-1 min-w-0 rounded-lg bg-[#12141c] border border-white/12 px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-indigo-400"
            />
            <button
              type="button"
              onClick={() => setShowKey((v) => !v)}
              title={showKey ? 'Ẩn API Key' : 'Hiện API Key'}
              className="p-1.5 rounded-lg bg-[#12141c] border border-white/12 text-slate-400 hover:text-white cursor-pointer"
            >
              {showKey ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
            </button>
          </div>

          <div className="pt-2 mt-2 border-t border-white/8 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[10.5px] font-medium text-slate-300">Cấu hình Model</span>
              <button
                type="button"
                disabled={!apiKey.trim() || loadingModels}
                onClick={handleFetchModels}
                className="text-[10px] px-2 py-0.5 rounded bg-indigo-500/20 hover:bg-indigo-500/30 text-indigo-300 cursor-pointer disabled:opacity-40"
              >
                {loadingModels ? 'Đang tải...' : 'Tải DS model của Key'}
              </button>
            </div>
            <div className="space-y-1">
              <label className="text-[10.5px] text-slate-400">Model Chỉnh màu (JSON)</label>
              <input
                type="text"
                list="gemini-models-list"
                value={colorModel}
                onChange={(e) => {
                  setColorModel(e.target.value);
                  saveModels(e.target.value, imageModel);
                }}
                className="w-full rounded-lg bg-[#12141c] border border-white/12 px-2.5 py-1 text-[11px] text-slate-200 focus:outline-none focus:border-indigo-400"
              />
            </div>
            <div className="space-y-1">
              <label className="text-[10.5px] text-slate-400">Model Biến đổi ảnh (Image)</label>
              <input
                type="text"
                list="gemini-models-list"
                value={imageModel}
                onChange={(e) => {
                  setImageModel(e.target.value);
                  saveModels(colorModel, e.target.value);
                }}
                className="w-full rounded-lg bg-[#12141c] border border-white/12 px-2.5 py-1 text-[11px] text-slate-200 focus:outline-none focus:border-indigo-400"
              />
            </div>
            {availableModels.length > 0 && (
              <datalist id="gemini-models-list">
                {availableModels.map((m) => (
                  <option key={m} value={m} />
                ))}
              </datalist>
            )}
          </div>
        </div>
      )}

      {/* Chọn 2 chế độ chỉnh bằng câu lệnh */}
      <div className="grid grid-cols-2 gap-1.5 bg-[#12141c] p-1 rounded-xl border border-white/8">
        <button
          disabled={isRunning}
          onClick={() => {
            setMode('color');
            setErrorText(null);
          }}
          className={`py-2 px-2 rounded-lg text-[11px] font-medium flex items-center justify-center gap-1.5 transition cursor-pointer ${
            mode === 'color'
              ? 'bg-indigo-500/25 text-indigo-200 ring-1 ring-indigo-400/50'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <SlidersHorizontal className="w-3.5 h-3.5" />
          <span>Chỉnh màu & Da</span>
        </button>
        <button
          disabled={isRunning}
          onClick={() => {
            setMode('image');
            setErrorText(null);
          }}
          className={`py-2 px-2 rounded-lg text-[11px] font-medium flex items-center justify-center gap-1.5 transition cursor-pointer ${
            mode === 'image'
              ? 'bg-violet-500/25 text-violet-200 ring-1 ring-violet-400/50'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <ImageIcon className="w-3.5 h-3.5" />
          <span>Sửa nội dung ảnh</span>
        </button>
      </div>

      <p className="text-[11px] text-slate-400 leading-relaxed">
        {mode === 'color'
          ? 'Nhập yêu cầu chỉnh màu & làm đẹp: tự chạy Gemini AI nếu có key, hoặc Chỉnh nhanh theo từ khóa tức thì khi không có key.'
          : 'AI tạo lại trực tiếp nội dung ảnh theo mô tả (đổi nền, đổi trời, xóa người...). Nhấn Ctrl + Z để hoàn tác.'}
        {remainingQuota !== null && (
          <span className="block mt-1 text-indigo-300 font-medium">
            Lượt AI server còn lại hôm nay: {remainingQuota} lượt
          </span>
        )}
      </p>

      {/* Ô nhập câu lệnh */}
      <div className="space-y-2">
        <textarea
          rows={3}
          value={prompt}
          disabled={isRunning}
          onChange={(e) => setPrompt(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
              e.preventDefault();
              handleRun();
            }
          }}
          placeholder={
            mode === 'color'
              ? 'Ví dụ: Làm ảnh sáng trong trẻo kiểu Nhật Bản, mịn da nhẹ và ấm áp hơn...'
              : 'Ví dụ: Đổi bầu trời thành hoàng hôn rực rỡ, giữ nguyên người trong ảnh...'
          }
          className="w-full rounded-xl bg-[#1e212b] border border-white/15 px-3 py-2.5 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-indigo-400 resize-none"
        />

        <button
          disabled={isRunning || !prompt.trim()}
          onClick={handleRun}
          className="w-full py-2.5 rounded-xl bg-gradient-to-r from-indigo-500 via-violet-500 to-fuchsia-500 hover:from-indigo-400 hover:to-fuchsia-400 text-white text-xs font-semibold flex items-center justify-center gap-2 shadow-md shadow-indigo-500/25 transition cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
        >
          {isRunning ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>AI đang xử lý ảnh...</span>
            </>
          ) : (
            <>
              <Send className="w-3.5 h-3.5" />
              <span>Chạy câu lệnh AI (Ctrl + Enter)</span>
            </>
          )}
        </button>
      </div>

      {/* Phản hồi từ AI */}
      {resultText && !isRunning && (
        <div className="p-3 rounded-xl bg-emerald-500/12 border border-emerald-400/30 flex items-start gap-2 text-[11px] text-emerald-200 leading-relaxed">
          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-400" />
          <span>{resultText}</span>
        </div>
      )}

      {errorText && !isRunning && (
        <div className="p-3 rounded-xl bg-rose-500/12 border border-rose-400/30 flex items-start gap-2 text-[11px] text-rose-200 leading-relaxed">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-400" />
          <span>{errorText}</span>
        </div>
      )}

      {/* Gợi ý câu lệnh nhanh */}
      <div className="space-y-1.5 pt-1">
        <div className="text-[11px] font-medium text-slate-400 flex items-center gap-1">
          <Sparkles className="w-3 h-3 text-amber-400" />
          <span>Gợi ý câu lệnh nhanh (nhấn để điền):</span>
        </div>
        <div className="space-y-1.5">
          {suggestions.map((text) => (
            <button
              key={text}
              type="button"
              disabled={isRunning}
              onClick={() => setPrompt(text)}
              className="w-full text-left px-2.5 py-2 rounded-lg bg-[#1e212b] hover:bg-indigo-500/15 border border-white/8 hover:border-indigo-400/40 text-[11px] text-slate-300 hover:text-white transition cursor-pointer"
            >
              “{text}”
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
