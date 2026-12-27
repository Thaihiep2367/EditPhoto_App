import React, { useRef, useState } from 'react';
import {
  History,
  ImagePlus,
  Layers,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { SavedDraft } from '../utils/storage';

interface WelcomeDropzoneProps {
  onFileSelected: (file: File) => void;
  onLoadSample: (variant: 'sunset' | 'studio') => void;
  savedDraft?: SavedDraft | null;
  onResumeDraft?: () => void;
  onDiscardDraft?: () => void;
}

export const WelcomeDropzone: React.FC<WelcomeDropzoneProps> = ({
  onFileSelected,
  onLoadSample,
  savedDraft,
  onResumeDraft,
  onDiscardDraft,
}) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file && file.type.startsWith('image/')) {
      onFileSelected(file);
    }
  };

  return (
    <div className="flex-1 flex items-center justify-center p-6 overflow-y-auto bg-[radial-gradient(ellipse_at_top,_rgba(99,102,241,0.12),_transparent_60%)]">
      <div className="w-full max-w-2xl">
        <div className="text-center mb-7">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-500/15 text-indigo-300 text-xs font-medium mb-3 ring-1 ring-indigo-400/30">
            <Sparkles className="w-3.5 h-3.5" />
            Chỉnh ảnh trực tiếp trên trình duyệt — Không tải ảnh lên máy chủ
          </div>
          <h1 className="text-3xl sm:text-4xl font-bold text-white tracking-tight">
            Chỉnh sửa ảnh nhanh & dễ dùng
          </h1>
          <p className="text-slate-400 text-sm mt-2 max-w-lg mx-auto">
            Chỉnh ánh sáng, bộ lọc màu, cắt xoay, vẽ tay, thêm chữ và quản lý nhiều lớp ảnh ngay tại đây.
          </p>
        </div>

        {/* Thẻ khôi phục bài đang chỉnh dở */}
        {savedDraft && onResumeDraft && (
          <div className="mb-5 p-3.5 rounded-2xl bg-indigo-500/12 border border-indigo-400/35 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <img
                src={savedDraft.imageSrc}
                alt={savedDraft.imageName}
                className="w-12 h-12 rounded-xl object-cover border border-white/15 shrink-0"
              />
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-indigo-200">
                  <History className="w-3.5 h-3.5 shrink-0" />
                  <span>Phát hiện bài đang chỉnh dở</span>
                </div>
                <div className="text-xs text-slate-300 truncate mt-0.5">
                  {savedDraft.imageName} ({savedDraft.layers.length} lớp)
                </div>
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                onClick={onResumeDraft}
                className="px-3.5 py-2 rounded-xl bg-indigo-500 hover:bg-indigo-400 text-white text-xs font-semibold shadow-md shadow-indigo-500/20 transition cursor-pointer"
              >
                Mở lại bài
              </button>
              {onDiscardDraft && (
                <button
                  onClick={onDiscardDraft}
                  title="Xóa bản lưu này"
                  className="p-2 rounded-xl text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 transition cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        )}

        {/* Vùng kéo thả */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          onClick={() => inputRef.current?.click()}
          className={`rounded-2xl border-2 border-dashed p-6 sm:p-10 text-center transition cursor-pointer ${
            isDragging
              ? 'border-indigo-400 bg-indigo-500/15 scale-[1.01]'
              : 'border-white/15 bg-[#171921]/90 hover:border-indigo-400/60 hover:bg-[#1b1e28]'
          }`}
        >
          <input
            ref={inputRef}
            type="file"
            accept="image/*"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) onFileSelected(file);
            }}
            className="hidden"
          />

          <div className="w-16 h-16 rounded-2xl bg-indigo-500/15 text-indigo-400 flex items-center justify-center mx-auto mb-4 ring-1 ring-indigo-400/30">
            <Upload className="w-7 h-7" />
          </div>

          <p className="text-base font-semibold text-white">
            Kéo thả ảnh vào đây hoặc nhấn để chọn ảnh
          </p>
          <p className="text-xs text-slate-400 mt-1.5">
            Hỗ trợ PNG, JPG, WebP, GIF — Bạn cũng có thể nhấn Ctrl + V để dán ảnh trực tiếp
          </p>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              inputRef.current?.click();
            }}
            className="mt-5 inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-500 hover:bg-indigo-400 text-white text-sm font-semibold shadow-lg shadow-indigo-500/25 transition cursor-pointer"
          >
            <ImagePlus className="w-4 h-4" />
            Chọn ảnh từ máy tính
          </button>
        </div>

        {/* Ảnh mẫu dùng thử nhanh */}
        <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
          <span className="text-xs text-slate-400">Hoặc thử nhanh với ảnh mẫu:</span>
          <button
            onClick={() => onLoadSample('sunset')}
            className="px-3.5 py-1.5 rounded-lg bg-white/6 hover:bg-white/12 text-xs font-medium text-slate-200 border border-white/10 transition cursor-pointer"
          >
            Ảnh phong cảnh hoàng hôn
          </button>
          <button
            onClick={() => onLoadSample('studio')}
            className="px-3.5 py-1.5 rounded-lg bg-white/6 hover:bg-white/12 text-xs font-medium text-slate-200 border border-white/10 transition cursor-pointer"
          >
            Ảnh hình học Studio
          </button>
        </div>

        {/* 3 điểm nổi bật */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mt-8">
          <div className="p-3.5 rounded-xl bg-[#171921] border border-white/8">
            <SlidersHorizontal className="w-4 h-4 text-indigo-400 mb-2" />
            <div className="text-xs font-semibold text-white">Chỉnh màu trực quan</div>
            <p className="text-[11px] text-slate-400 mt-1">
              Thanh trượt mượt mà, 10 bộ lọc sẵn và giữ để so sánh với ảnh gốc.
            </p>
          </div>
          <div className="p-3.5 rounded-xl bg-[#171921] border border-white/8">
            <Layers className="w-4 h-4 text-emerald-400 mb-2" />
            <div className="text-xs font-semibold text-white">Hỗ trợ nhiều lớp ảnh</div>
            <p className="text-[11px] text-slate-400 mt-1">
              Tách riêng lớp vẽ, lớp chữ với độ mờ và chế độ hòa trộn như Photoshop.
            </p>
          </div>
          <div className="p-3.5 rounded-xl bg-[#171921] border border-white/8">
            <Sparkles className="w-4 h-4 text-amber-400 mb-2" />
            <div className="text-xs font-semibold text-white">Riêng tư tuyệt đối</div>
            <p className="text-[11px] text-slate-400 mt-1">
              Mọi thao tác xử lý 100% trên máy bạn, xuất ảnh PNG/JPG/WebP sắc nét.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
