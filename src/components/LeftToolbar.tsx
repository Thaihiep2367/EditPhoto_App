import React from 'react';
import {
  Bot,
  Crop,
  Eclipse,
  Frame,
  Layers,
  Paintbrush,
  Shapes,
  SlidersHorizontal,
  Smile,
  Sparkles,
  Type,
  Wand2,
} from 'lucide-react';
import { useEditorStore } from '../store/useEditorStore';
import { ToolId } from '../types/editor';

interface ToolItem {
  id: ToolId;
  label: string;
  hint: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: string;
}

const TOOLS: ToolItem[] = [
  {
    id: 'adjust',
    label: 'Chỉnh màu',
    hint: 'Ánh sáng, tương phản, bão hòa, nhiệt độ màu',
    icon: SlidersHorizontal,
  },
  {
    id: 'filters',
    label: 'Bộ lọc',
    hint: 'LUT 3D (.cube) và bộ lọc Lightroom (.xmp)',
    icon: Sparkles,
  },
  {
    id: 'beauty',
    label: 'Làm đẹp',
    hint: 'Auto làm đẹp 1 chạm: mịn da, sáng da, hồng hào, giảm quầng thâm',
    icon: Smile,
  },
  {
    id: 'prompt',
    label: 'AI Lệnh',
    hint: 'Chỉnh ảnh tự động bằng câu lệnh tiếng Việt qua Gemini API Key',
    icon: Bot,
    badge: 'New',
  },
  {
    id: 'frame',
    label: 'Khung',
    hint: 'Khung Polaroid, Phim 35mm, dấu ngày 90s và Watermark hàng loạt',
    icon: Frame,
  },
  {
    id: 'crop',
    label: 'Cắt & Xoay',
    hint: 'Kéo khung cắt trực tiếp, xoay và lật ảnh',
    icon: Crop,
  },
  {
    id: 'brush',
    label: 'Vẽ & Tẩy',
    hint: 'Vẽ tự do hoặc tẩy nét trên lớp riêng',
    icon: Paintbrush,
  },
  {
    id: 'shapes',
    label: 'Hình khối',
    hint: 'Thêm hình chữ nhật, hình tròn, mũi tên, ngôi sao',
    icon: Shapes,
  },
  {
    id: 'text',
    label: 'Thêm chữ',
    hint: 'Chèn văn bản, chọn font, màu và kéo vị trí',
    icon: Type,
  },
  {
    id: 'mask',
    label: 'Mặt nạ',
    hint: 'Ẩn hoặc hiện lại từng vùng của lớp ảnh (Layer Mask)',
    icon: Eclipse,
  },
  {
    id: 'layers',
    label: 'Lớp ảnh',
    hint: 'Chèn thêm ảnh, quản lý nhiều lớp, độ mờ và hòa trộn',
    icon: Layers,
  },
  {
    id: 'ai',
    label: 'Nâng cao',
    hint: 'Tách nền AI (ONNX), xóa chi tiết nhỏ, làm nét + phóng to 2x',
    icon: Wand2,
    badge: 'AI',
  },
];

interface LeftToolbarProps {
  mobileSheetOpen?: boolean;
  onSelectToolMobile?: (tool: ToolId) => void;
}

export const LeftToolbar: React.FC<LeftToolbarProps> = ({
  mobileSheetOpen = false,
  onSelectToolMobile,
}) => {
  const { activeTool, setActiveTool } = useEditorStore();

  return (
    <>
      {/* Thanh công cụ dọc cho Máy tính (Desktop) */}
      <aside className="hidden md:flex w-20 shrink-0 bg-[#171921] border-r border-white/10 py-2.5 px-2 flex-col items-center gap-1 select-none overflow-y-auto">
        {TOOLS.map((tool) => {
          const Icon = tool.icon;
          const active = activeTool === tool.id;
          return (
            <button
              key={tool.id}
              onClick={() => setActiveTool(tool.id)}
              title={tool.hint}
              className={`relative w-full py-2 px-1 rounded-xl flex flex-col items-center justify-center gap-1 transition cursor-pointer ${
                active
                  ? 'bg-indigo-500/20 text-indigo-300 ring-1 ring-indigo-400/50'
                  : 'text-slate-400 hover:text-slate-100 hover:bg-white/5'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span className="text-[10.5px] font-medium leading-tight text-center">
                {tool.label}
              </span>
              {tool.badge && (
                <span className="absolute top-0.5 right-0.5 text-[8.5px] px-1 py-0.2 rounded-full bg-violet-500/80 text-white font-semibold">
                  {tool.badge}
                </span>
              )}
            </button>
          );
        })}
      </aside>

      {/* Thanh công cụ ngang dưới đáy cho Điện thoại (Mobile) */}
      <nav className="flex md:hidden order-3 shrink-0 bg-[#171921] border-t border-white/10 px-2 pt-1.5 pb-[max(0.45rem,env(safe-area-inset-bottom))] gap-1 overflow-x-auto no-scrollbar select-none z-30">
        {TOOLS.map((tool) => {
          const Icon = tool.icon;
          const active = activeTool === tool.id;
          return (
            <button
              key={tool.id}
              onClick={() => {
                if (onSelectToolMobile) {
                  onSelectToolMobile(tool.id);
                } else {
                  setActiveTool(tool.id);
                }
              }}
              className={`relative shrink-0 min-w-[64px] py-1.5 px-2 rounded-xl flex flex-col items-center justify-center gap-1 transition cursor-pointer ${
                active && mobileSheetOpen
                  ? 'bg-indigo-500/25 text-indigo-200 ring-1 ring-indigo-400/60'
                  : active
                    ? 'bg-white/10 text-indigo-300'
                    : 'text-slate-400 active:bg-white/8'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span className="text-[10px] font-medium leading-tight whitespace-nowrap">
                {tool.label}
              </span>
              {tool.badge && (
                <span className="absolute top-0.5 right-1 text-[8px] px-1 rounded-full bg-violet-500/90 text-white font-semibold">
                  {tool.badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>
    </>
  );
};
