import React, { useRef, useState } from 'react';
import JSZip from 'jszip';
import { Download, Images, Loader2, Trash2, Upload, X } from 'lucide-react';
import { DEFAULT_TRANSFORM } from '../constants/presets';
import { useEditorStore } from '../store/useEditorStore';
import { ExportFormat, Layer } from '../types/editor';
import { exportComposition } from '../utils/canvasEngine';

function loadFileAsImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = (err) => {
      URL.revokeObjectURL(url);
      reject(err);
    };
    img.src = url;
  });
}

export const BatchExportModal: React.FC = () => {
  const inputRef = useRef<HTMLInputElement>(null);
  const { showBatchModal, setShowBatchModal, adjustments } = useEditorStore();

  const [files, setFiles] = useState<File[]>([]);
  const [format, setFormat] = useState<ExportFormat>('image/jpeg');
  const [quality, setQuality] = useState(90);
  const [processing, setProcessing] = useState(false);
  const [progressText, setProgressText] = useState('');
  const [progressPct, setProgressPct] = useState(0);

  if (!showBatchModal) return null;

  const handleAddFiles = (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = Array.from(e.target.files ?? []).filter((f) =>
      f.type.startsWith('image/')
    );
    if (picked.length > 0) {
      setFiles((prev) => [...prev, ...picked]);
    }
    e.target.value = '';
  };

  const handleRunBatch = async () => {
    if (files.length === 0 || processing) return;
    setProcessing(true);
    setProgressPct(0);

    try {
      const zip = new JSZip();
      const ext = format === 'image/png' ? 'png' : format === 'image/jpeg' ? 'jpg' : 'webp';
      const baseLayerOnly: Layer[] = [
        {
          id: 'batch-base',
          name: 'Ảnh gốc',
          type: 'image',
          visible: true,
          opacity: 100,
          blendMode: 'source-over',
          locked: false,
        },
      ];

      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        setProgressText(`Đang xử lý ảnh ${i + 1}/${files.length}: ${file.name}`);
        setProgressPct(Math.round(((i + 0.5) / files.length) * 90));

        const img = await loadFileAsImage(file);
        const blob = await exportComposition(
          img,
          {
            adjustments,
            transform: { ...DEFAULT_TRANSFORM, crop: { ...DEFAULT_TRANSFORM.crop } },
            layers: baseLayerOnly,
          },
          format,
          quality / 100
        );

        if (blob) {
          const baseName = file.name.replace(/\.[^/.]+$/, '') || `anh-${i + 1}`;
          zip.file(`${baseName}-lumina.${ext}`, blob);
        }
      }

      setProgressText('Đang nén tất cả ảnh thành file .zip...');
      setProgressPct(95);
      const zipBlob = await zip.generateAsync({ type: 'blob' });

      const url = URL.createObjectURL(zipBlob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `lumina-hang-loat-${files.length}-anh.zip`;
      a.click();
      URL.revokeObjectURL(url);

      setProgressPct(100);
      setProgressText('Hoàn tất! File .zip đã được tải xuống.');
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="w-full max-w-lg rounded-2xl bg-[#1a1d27] border border-white/12 shadow-2xl overflow-hidden flex flex-col max-h-[88dvh]">
        <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-emerald-500/15 text-emerald-400 flex items-center justify-center">
              <Images className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-white">
                Sửa màu hàng loạt & Xuất .zip
              </h3>
              <p className="text-[11px] text-slate-400">
                Áp dụng bộ lọc & thông số màu hiện tại cho nhiều ảnh cùng lúc
              </p>
            </div>
          </div>
          <button
            disabled={processing}
            onClick={() => setShowBatchModal(false)}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer disabled:opacity-40"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 overflow-y-auto flex-1">
          <input
            ref={inputRef}
            type="file"
            accept="image/*"
            multiple
            onChange={handleAddFiles}
            className="hidden"
          />

          <button
            type="button"
            disabled={processing}
            onClick={() => inputRef.current?.click()}
            className="w-full py-4 rounded-xl border-2 border-dashed border-white/15 hover:border-indigo-400/60 bg-[#12141c] text-xs font-medium text-slate-200 flex flex-col items-center gap-1.5 transition cursor-pointer disabled:opacity-50"
          >
            <Upload className="w-5 h-5 text-indigo-400" />
            <span>Nhấn để chọn nhiều ảnh cần áp màu</span>
            <span className="text-[10.5px] text-slate-400">
              Đã chọn: {files.length} ảnh
            </span>
          </button>

          {files.length > 0 && (
            <div className="max-h-36 overflow-y-auto space-y-1.5 pr-1">
              {files.map((f, idx) => (
                <div
                  key={`${f.name}-${idx}`}
                  className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg bg-[#12141c] border border-white/8 text-xs"
                >
                  <span className="truncate text-slate-200">{f.name}</span>
                  <button
                    type="button"
                    disabled={processing}
                    onClick={() => setFiles((prev) => prev.filter((_, i) => i !== idx))}
                    className="text-slate-400 hover:text-rose-400 cursor-pointer disabled:opacity-30"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}

          <div className="grid grid-cols-3 gap-2">
            {[
              { val: 'image/jpeg' as const, name: 'JPG', desc: 'Nhẹ, nhanh' },
              { val: 'image/png' as const, name: 'PNG', desc: 'Không nén' },
              { val: 'image/webp' as const, name: 'WebP', desc: 'Tối ưu Web' },
            ].map((opt) => (
              <button
                key={opt.val}
                disabled={processing}
                onClick={() => setFormat(opt.val)}
                className={`p-2 rounded-xl border text-left transition cursor-pointer ${
                  format === opt.val
                    ? 'bg-indigo-500/20 border-indigo-400 text-white'
                    : 'bg-[#12141c] border-white/10 text-slate-300'
                }`}
              >
                <div className="text-xs font-semibold">{opt.name}</div>
                <div className="text-[10px] text-slate-400">{opt.desc}</div>
              </button>
            ))}
          </div>

          {format !== 'image/png' && (
            <div className="space-y-1">
              <div className="flex justify-between text-xs">
                <span className="text-slate-300">Chất lượng nén</span>
                <span className="text-indigo-300 font-semibold">{quality}%</span>
              </div>
              <input
                type="range"
                min={40}
                max={100}
                value={quality}
                disabled={processing}
                onChange={(e) => setQuality(Number(e.target.value))}
                className="studio-slider"
              />
            </div>
          )}

          {progressText && (
            <div className="p-3 rounded-xl bg-indigo-500/12 border border-indigo-400/30 space-y-2">
              <div className="flex items-center gap-2 text-xs text-indigo-200">
                {processing && <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />}
                <span className="truncate">{progressText}</span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
                <div
                  className="h-full bg-indigo-400 transition-all duration-200"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </div>
          )}
        </div>

        <div className="px-5 py-3.5 bg-[#14161e] border-t border-white/10 flex items-center justify-between gap-2">
          <button
            disabled={processing || files.length === 0}
            onClick={() => setFiles([])}
            className="text-xs text-slate-400 hover:text-rose-300 cursor-pointer disabled:opacity-35"
          >
            Xóa danh sách
          </button>
          <div className="flex items-center gap-2">
            <button
              disabled={processing}
              onClick={() => setShowBatchModal(false)}
              className="px-4 py-2 rounded-xl text-xs font-medium text-slate-300 hover:bg-white/10 cursor-pointer"
            >
              Đóng
            </button>
            <button
              disabled={processing || files.length === 0}
              onClick={handleRunBatch}
              className="px-4 py-2 rounded-xl text-xs font-semibold bg-emerald-500 hover:bg-emerald-400 text-slate-950 flex items-center gap-1.5 shadow-md transition cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
            >
              {processing ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Download className="w-4 h-4" />
              )}
              <span>Áp màu & Tải .zip</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
