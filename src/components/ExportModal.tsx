import React, { useState } from 'react';
import { Download, X } from 'lucide-react';
import { useEditorStore } from '../store/useEditorStore';
import { ExportFormat } from '../types/editor';
import { exportComposition, getOutputDimensions } from '../utils/canvasEngine';

interface ExportModalProps {
  sourceImage: HTMLImageElement | null;
}

export const ExportModal: React.FC<ExportModalProps> = ({ sourceImage }) => {
  const {
    showExportModal,
    setShowExportModal,
    imageName,
    adjustments,
    transform,
    layers,
  } = useEditorStore();

  const [fileName, setFileName] = useState(`${imageName}-da-chinh`);
  const [format, setFormat] = useState<ExportFormat>('image/png');
  const [quality, setQuality] = useState(92);
  const [isExporting, setIsExporting] = useState(false);

  if (!showExportModal || !sourceImage) return null;

  const dims = getOutputDimensions(sourceImage, transform);
  const ext = format === 'image/png' ? 'png' : format === 'image/jpeg' ? 'jpg' : 'webp';

  const handleDownload = async () => {
    setIsExporting(true);
    try {
      const blob = await exportComposition(
        sourceImage,
        { adjustments, transform, layers },
        format,
        quality / 100
      );
      if (!blob) return;

      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${fileName.trim() || 'anh-chinh-sua'}.${ext}`;
      a.click();
      URL.revokeObjectURL(url);
      setShowExportModal(false);
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-2xl bg-[#1a1d27] border border-white/12 shadow-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between">
          <div>
            <h3 className="text-base font-semibold text-white">Xuất ảnh thành phẩm</h3>
            <p className="text-xs text-slate-400">
              Kích thước đầu ra: {dims.width} × {dims.height} px
            </p>
          </div>
          <button
            onClick={() => setShowExportModal(false)}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-slate-300">Tên tệp tin</label>
            <div className="flex items-center rounded-xl bg-[#12141c] border border-white/12 overflow-hidden">
              <input
                type="text"
                value={fileName}
                onChange={(e) => setFileName(e.target.value)}
                className="flex-1 bg-transparent px-3 py-2 text-sm text-white focus:outline-none"
              />
              <span className="px-3 text-xs text-slate-400 border-l border-white/10">
                .{ext}
              </span>
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-slate-300">Định dạng ảnh</label>
            <div className="grid grid-cols-3 gap-2">
              {[
                { val: 'image/png' as const, name: 'PNG', desc: 'Sắc nét, trong suốt' },
                { val: 'image/jpeg' as const, name: 'JPG', desc: 'Nhẹ, phổ biến' },
                { val: 'image/webp' as const, name: 'WebP', desc: 'Tối ưu cho Web' },
              ].map((opt) => (
                <button
                  key={opt.val}
                  onClick={() => setFormat(opt.val)}
                  className={`p-2.5 rounded-xl border text-left transition cursor-pointer ${
                    format === opt.val
                      ? 'bg-indigo-500/20 border-indigo-400 text-white'
                      : 'bg-[#12141c] border-white/10 text-slate-300 hover:border-white/25'
                  }`}
                >
                  <div className="text-xs font-semibold">{opt.name}</div>
                  <div className="text-[10px] text-slate-400 mt-0.5">{opt.desc}</div>
                </button>
              ))}
            </div>
          </div>

          {format !== 'image/png' && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-300 font-medium">Chất lượng nén</span>
                <span className="text-indigo-300 font-semibold">{quality}%</span>
              </div>
              <input
                type="range"
                min={30}
                max={100}
                value={quality}
                onChange={(e) => setQuality(Number(e.target.value))}
                className="studio-slider"
              />
            </div>
          )}
        </div>

        <div className="px-5 py-3.5 bg-[#14161e] border-t border-white/10 flex items-center justify-end gap-2">
          <button
            onClick={() => setShowExportModal(false)}
            className="px-4 py-2 rounded-xl text-xs font-medium text-slate-300 hover:bg-white/10 transition cursor-pointer"
          >
            Hủy
          </button>
          <button
            onClick={handleDownload}
            disabled={isExporting}
            className="px-4 py-2 rounded-xl text-xs font-semibold bg-indigo-500 hover:bg-indigo-400 text-white flex items-center gap-1.5 shadow-md shadow-indigo-500/25 transition cursor-pointer disabled:opacity-60"
          >
            <Download className="w-4 h-4" />
            <span>{isExporting ? 'Đang xuất...' : 'Tải ảnh xuống'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
