import React, { useRef } from 'react';
import {
  Columns2,
  Download,
  FolderOpen,
  Images,
  Redo2,
  RotateCcw,
  Sparkles,
  Undo2,
} from 'lucide-react';
import { useEditorStore } from '../store/useEditorStore';

interface TopBarProps {
  onFileSelected: (file: File) => void;
}

export const TopBar: React.FC<TopBarProps> = ({ onFileSelected }) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const {
    imageSrc,
    imageName,
    naturalWidth,
    naturalHeight,
    past,
    future,
    isComparing,
    setIsComparing,
    setShowExportModal,
    setShowBatchModal,
    undo,
    redo,
    resetAll,
  } = useEditorStore();

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onFileSelected(file);
      e.target.value = '';
    }
  };

  return (
    <header className="h-12 md:h-14 shrink-0 bg-[#171921] border-b border-white/10 px-2.5 md:px-4 flex items-center justify-between gap-1.5 md:gap-3 select-none">
      {/* Trái: Logo + Thông tin ảnh */}
      <div className="flex items-center gap-2 md:gap-3 min-w-0">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 md:w-8 md:h-8 rounded-lg bg-gradient-to-br from-indigo-500 to-violet-600 flex items-center justify-center shadow-md shadow-indigo-500/25 shrink-0">
            <Sparkles className="w-3.5 h-3.5 md:w-4 md:h-4 text-white" />
          </div>
          <span className="font-semibold text-xs sm:text-sm tracking-tight text-white hidden xs:inline sm:inline">
            Lumina Studio
          </span>
        </div>

        {imageSrc && (
          <div className="hidden sm:flex items-center gap-2 pl-3 border-l border-white/10 min-w-0">
            <span className="text-xs text-slate-200 font-medium truncate max-w-[180px]">
              {imageName}
            </span>
            <span className="text-[11px] text-slate-400 bg-white/5 px-2 py-0.5 rounded-md shrink-0">
              {naturalWidth} × {naturalHeight} px
            </span>
          </div>
        )}
      </div>

      {/* Giữa: Hoàn tác / Làm lại / So sánh ảnh gốc */}
      {imageSrc && (
        <div className="flex items-center gap-0.5 sm:gap-1.5">
          <button
            onClick={undo}
            disabled={past.length === 0}
            title="Hoàn tác (Ctrl + Z)"
            className="flex items-center gap-1.5 p-2 md:px-2.5 md:py-1.5 rounded-lg text-xs font-medium text-slate-200 hover:bg-white/10 disabled:opacity-35 disabled:hover:bg-transparent transition cursor-pointer disabled:cursor-not-allowed"
          >
            <Undo2 className="w-4 h-4" />
            <span className="hidden md:inline">Hoàn tác</span>
          </button>

          <button
            onClick={redo}
            disabled={future.length === 0}
            title="Làm lại (Ctrl + Y)"
            className="flex items-center gap-1.5 p-2 md:px-2.5 md:py-1.5 rounded-lg text-xs font-medium text-slate-200 hover:bg-white/10 disabled:opacity-35 disabled:hover:bg-transparent transition cursor-pointer disabled:cursor-not-allowed"
          >
            <Redo2 className="w-4 h-4" />
            <span className="hidden md:inline">Làm lại</span>
          </button>

          <div className="w-px h-4 md:h-5 bg-white/10 mx-0.5 md:mx-1" />

          <button
            onClick={() => setIsComparing(!isComparing)}
            title="Bật/tắt thanh kéo so sánh Ảnh gốc & Ảnh đã chỉnh"
            className={`flex items-center gap-1.5 p-2 sm:px-3 sm:py-1.5 rounded-lg text-xs font-medium transition cursor-pointer ${
              isComparing
                ? 'bg-amber-500/20 text-amber-300 ring-1 ring-amber-400/50'
                : 'bg-white/5 text-slate-200 hover:bg-white/10'
            }`}
          >
            <Columns2 className="w-4 h-4" />
            <span className="hidden sm:inline">So sánh</span>
          </button>

          <button
            onClick={resetAll}
            title="Đặt lại toàn bộ chỉnh sửa về ban đầu"
            className="flex items-center gap-1.5 p-2 md:px-2.5 md:py-1.5 rounded-lg text-xs font-medium text-slate-300 hover:text-rose-300 hover:bg-rose-500/10 transition cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span className="hidden lg:inline">Đặt lại</span>
          </button>
        </div>
      )}

      {/* Phải: Mở ảnh mới + Sửa hàng loạt + Xuất ảnh */}
      <div className="flex items-center gap-1.5 md:gap-2">
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          onChange={handleFileChange}
          className="hidden"
        />

        <button
          onClick={() => fileInputRef.current?.click()}
          title={imageSrc ? 'Mở ảnh khác' : 'Mở ảnh'}
          className="flex items-center gap-1.5 p-2 sm:px-3 sm:py-1.5 rounded-lg text-xs font-medium bg-white/8 hover:bg-white/15 text-slate-100 transition cursor-pointer"
        >
          <FolderOpen className="w-4 h-4" />
          <span className="hidden sm:inline">{imageSrc ? 'Mở ảnh khác' : 'Mở ảnh'}</span>
        </button>

        {imageSrc && (
          <button
            onClick={() => setShowBatchModal(true)}
            title="Áp màu hiện tại cho nhiều ảnh cùng lúc và xuất file .zip"
            className="flex items-center gap-1.5 p-2 sm:px-3 sm:py-1.5 rounded-lg text-xs font-medium bg-white/8 hover:bg-white/15 text-slate-100 transition cursor-pointer"
          >
            <Images className="w-4 h-4 text-emerald-400" />
            <span className="hidden lg:inline">Hàng loạt</span>
          </button>
        )}

        {imageSrc && (
          <button
            onClick={() => setShowExportModal(true)}
            className="flex items-center gap-1.5 px-2.5 py-1.5 sm:px-3.5 rounded-lg text-xs font-semibold bg-indigo-500 hover:bg-indigo-400 text-white shadow-md shadow-indigo-500/25 transition cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>Xuất</span>
            <span className="hidden sm:inline -ml-1">ảnh</span>
          </button>
        )}
      </div>
    </header>
  );
};
