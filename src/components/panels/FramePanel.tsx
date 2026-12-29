import React from 'react';
import { Calendar, Frame, RotateCcw, Stamp } from 'lucide-react';
import { createDefaultFrameWatermark } from '../../constants/presets';
import { useEditorStore } from '../../store/useEditorStore';
import { FrameStyle, WatermarkPosition } from '../../types/editor';
import { SliderRow } from './SliderRow';

const FRAME_OPTIONS: { id: FrameStyle; label: string; desc: string }[] = [
  { id: 'none', label: 'Không khung', desc: 'Ảnh tràn viền' },
  { id: 'white', label: 'Viền trắng', desc: 'Tối giản Instagram' },
  { id: 'polaroid', label: 'Polaroid', desc: 'Có dòng chú thích' },
  { id: 'film', label: 'Phim 35mm', desc: 'Cuộn phim cổ điển' },
];

const WM_POSITIONS: { id: WatermarkPosition; label: string }[] = [
  { id: 'tl', label: 'Trên trái' },
  { id: 'tr', label: 'Trên phải' },
  { id: 'center', label: 'Chéo giữa' },
  { id: 'bl', label: 'Dưới trái' },
  { id: 'br', label: 'Dưới phải' },
];

export const FramePanel: React.FC = () => {
  const { adjustments, setFrameWatermark, resetFrameWatermark, commitHistory } =
    useEditorStore();

  const fw = adjustments.frameWatermark ?? createDefaultFrameWatermark();

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-sm font-semibold text-white">Khung ảnh & Watermark</h2>
          <p className="text-[11px] text-slate-400">
            Tự động áp dụng cho cả xuất đơn lẻ và Sửa hàng loạt (.zip)
          </p>
        </div>
        <button
          onClick={resetFrameWatermark}
          className="text-xs text-indigo-400 hover:text-indigo-300 font-medium flex items-center gap-1 cursor-pointer"
        >
          <RotateCcw className="w-3 h-3" />
          <span>Đặt lại</span>
        </button>
      </div>

      {/* 1. KHUNG VIỀN */}
      <div className="space-y-2.5">
        <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
          <Frame className="w-3.5 h-3.5" />
          <span>Kiểu khung viền</span>
        </div>

        <div className="grid grid-cols-2 gap-2">
          {FRAME_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              onClick={() => setFrameWatermark({ frameStyle: opt.id }, true)}
              className={`p-2.5 rounded-xl border text-left transition cursor-pointer ${
                fw.frameStyle === opt.id
                  ? 'bg-indigo-500/20 border-indigo-400 text-white'
                  : 'bg-[#1e212b] border-white/10 text-slate-300 hover:border-white/25'
              }`}
            >
              <div className="text-xs font-semibold">{opt.label}</div>
              <div className="text-[10px] text-slate-400 mt-0.5">{opt.desc}</div>
            </button>
          ))}
        </div>

        {(fw.frameStyle === 'white' || fw.frameStyle === 'polaroid') && (
          <div className="flex items-center justify-between pt-1">
            <span className="text-xs text-slate-300">Màu khung</span>
            <div className="flex items-center gap-1.5">
              {['#ffffff', '#f8f5ef', '#111827', '#fde8e8'].map((hex) => (
                <button
                  key={hex}
                  onClick={() => setFrameWatermark({ frameColor: hex }, true)}
                  className={`w-5 h-5 rounded-full border cursor-pointer ${
                    fw.frameColor.toLowerCase() === hex
                      ? 'border-indigo-400 ring-2 ring-indigo-400/50'
                      : 'border-white/25'
                  }`}
                  style={{ backgroundColor: hex }}
                />
              ))}
              <input
                type="color"
                value={fw.frameColor}
                onChange={(e) => setFrameWatermark({ frameColor: e.target.value })}
                className="w-6 h-6 rounded cursor-pointer bg-transparent border-0"
              />
            </div>
          </div>
        )}

        {fw.frameStyle === 'polaroid' && (
          <input
            type="text"
            value={fw.polaroidCaption}
            onFocus={commitHistory}
            onChange={(e) => setFrameWatermark({ polaroidCaption: e.target.value })}
            placeholder="Ghi chú dưới khung Polaroid (vd: Đà Lạt 2026)..."
            className="w-full rounded-xl bg-[#1e212b] border border-white/12 px-3 py-2 text-xs text-white focus:outline-none focus:border-indigo-400"
          />
        )}
      </div>

      {/* 2. DẤU NGÀY THÁNG MÁY PHIM 90s */}
      <div className="border-t border-white/8 pt-4 space-y-2.5">
        <div className="flex items-center justify-between">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
            <Calendar className="w-3.5 h-3.5 text-orange-400" />
            <span>Dấu ngày máy phim (90s)</span>
          </div>
          <button
            type="button"
            onClick={() =>
              setFrameWatermark({ dateStampEnabled: !fw.dateStampEnabled }, true)
            }
            className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border transition cursor-pointer ${
              fw.dateStampEnabled
                ? 'bg-orange-500/20 border-orange-400 text-orange-200'
                : 'bg-[#1e212b] border-white/10 text-slate-400'
            }`}
          >
            {fw.dateStampEnabled ? 'Đang bật' : 'Đang tắt'}
          </button>
        </div>

        {fw.dateStampEnabled && (
          <input
            type="text"
            value={fw.dateStampText}
            onFocus={commitHistory}
            onChange={(e) => setFrameWatermark({ dateStampText: e.target.value })}
            placeholder="'26 12 29"
            className="w-full rounded-xl bg-[#1e212b] border border-white/12 px-3 py-2 text-xs font-mono text-orange-300 focus:outline-none focus:border-orange-400"
          />
        )}
      </div>

      {/* 3. WATERMARK / CHỮ KÝ BẢN QUYỀN */}
      <div className="border-t border-white/8 pt-4 space-y-3">
        <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
          <Stamp className="w-3.5 h-3.5 text-emerald-400" />
          <span>Watermark / Chữ ký</span>
        </div>

        <input
          type="text"
          value={fw.watermarkText}
          onFocus={commitHistory}
          onChange={(e) => setFrameWatermark({ watermarkText: e.target.value })}
          placeholder="Nhập tên hoặc © bản quyền của bạn..."
          className="w-full rounded-xl bg-[#1e212b] border border-white/12 px-3 py-2 text-xs text-white focus:outline-none focus:border-indigo-400"
        />

        {fw.watermarkText.trim() && (
          <>
            <div className="grid grid-cols-3 gap-1.5">
              {WM_POSITIONS.map((pos) => (
                <button
                  key={pos.id}
                  onClick={() => setFrameWatermark({ watermarkPosition: pos.id }, true)}
                  className={`py-1.5 px-2 rounded-lg text-[10.5px] font-medium border transition cursor-pointer ${
                    fw.watermarkPosition === pos.id
                      ? 'bg-indigo-500/20 border-indigo-400 text-indigo-200'
                      : 'bg-[#1e212b] border-white/10 text-slate-300'
                  }`}
                >
                  {pos.label}
                </button>
              ))}
            </div>

            <SliderRow
              label="Cỡ chữ Watermark"
              value={fw.watermarkSize}
              min={14}
              max={72}
              defaultValue={28}
              unit="px"
              onCommit={commitHistory}
              onChange={(v) => setFrameWatermark({ watermarkSize: v })}
            />

            <SliderRow
              label="Độ mờ Watermark"
              value={fw.watermarkOpacity}
              min={10}
              max={100}
              defaultValue={65}
              unit="%"
              onCommit={commitHistory}
              onChange={(v) => setFrameWatermark({ watermarkOpacity: v })}
            />
          </>
        )}
      </div>
    </div>
  );
};
