export type LutCategory =
  | 'cinema'
  | 'film'
  | 'warm'
  | 'portrait'
  | 'nature'
  | 'moody'
  | 'bw'
  | 'custom';

export interface LutPreset {
  id: string;
  name: string;
  category: LutCategory;
  tag: string;
  url: string;
  size: number;
  accent: string;
}

export const LUT_CATEGORIES: { id: 'all' | LutCategory; label: string }[] = [
  { id: 'all', label: 'Tất cả' },
  { id: 'cinema', label: 'Điện ảnh' },
  { id: 'film', label: 'Phim nhựa' },
  { id: 'warm', label: 'Ấm / Hoàng hôn' },
  { id: 'portrait', label: 'Chân dung / IG' },
  { id: 'nature', label: 'Thiên nhiên' },
  { id: 'moody', label: 'Kịch tính' },
  { id: 'bw', label: 'Đen trắng' },
  { id: 'custom', label: 'Đã nhập (.cube)' },
];

export const BUILTIN_LUTS: LutPreset[] = [
  {
    "id": "lut-01-cinema",
    "name": "CINEMATIC (1)",
    "category": "cinema",
    "tag": "Điện ảnh",
    "url": "/luts/lut-01-cinema.png",
    "size": 17,
    "accent": "from-cyan-600 to-orange-500"
  },
  {
    "id": "lut-02-cinema",
    "name": "CINEMATIC (10)",
    "category": "cinema",
    "tag": "Điện ảnh",
    "url": "/luts/lut-02-cinema.png",
    "size": 17,
    "accent": "from-cyan-600 to-orange-500"
  },
  {
    "id": "lut-03-cinema",
    "name": "ORANGE _ TEAL 01",
    "category": "cinema",
    "tag": "Cam & Xanh ngọc",
    "url": "/luts/lut-03-cinema.png",
    "size": 17,
    "accent": "from-cyan-600 to-orange-500"
  },
  {
    "id": "lut-04-cinema",
    "name": "ORANGE _ TEAL 02",
    "category": "cinema",
    "tag": "Cam & Xanh ngọc",
    "url": "/luts/lut-04-cinema.png",
    "size": 17,
    "accent": "from-cyan-600 to-orange-500"
  },
  {
    "id": "lut-05-cinema",
    "name": "HOLLYWOOD (1)",
    "category": "cinema",
    "tag": "Hollywood",
    "url": "/luts/lut-05-cinema.png",
    "size": 17,
    "accent": "from-cyan-600 to-orange-500"
  },
  {
    "id": "lut-06-cinema",
    "name": "HOLLYWOOD (10)",
    "category": "cinema",
    "tag": "Hollywood",
    "url": "/luts/lut-06-cinema.png",
    "size": 17,
    "accent": "from-cyan-600 to-orange-500"
  },
  {
    "id": "lut-07-film",
    "name": "FILM LOOK (1)",
    "category": "film",
    "tag": "Phim nhựa",
    "url": "/luts/lut-07-film.png",
    "size": 17,
    "accent": "from-amber-500 to-stone-700"
  },
  {
    "id": "lut-08-film",
    "name": "FILM LOOK (10)",
    "category": "film",
    "tag": "Phim nhựa",
    "url": "/luts/lut-08-film.png",
    "size": 17,
    "accent": "from-amber-500 to-stone-700"
  },
  {
    "id": "lut-09-film",
    "name": "VINTAGE 01",
    "category": "film",
    "tag": "Hoài cổ",
    "url": "/luts/lut-09-film.png",
    "size": 17,
    "accent": "from-amber-500 to-stone-700"
  },
  {
    "id": "lut-10-film",
    "name": "VINTAGE 02",
    "category": "film",
    "tag": "Hoài cổ",
    "url": "/luts/lut-10-film.png",
    "size": 17,
    "accent": "from-amber-500 to-stone-700"
  },
  {
    "id": "lut-11-warm",
    "name": "SUNSET 01",
    "category": "warm",
    "tag": "Hoàng hôn",
    "url": "/luts/lut-11-warm.png",
    "size": 17,
    "accent": "from-orange-400 to-rose-500"
  },
  {
    "id": "lut-12-warm",
    "name": "SUNSET 02",
    "category": "warm",
    "tag": "Hoàng hôn",
    "url": "/luts/lut-12-warm.png",
    "size": 17,
    "accent": "from-orange-400 to-rose-500"
  },
  {
    "id": "lut-13-warm",
    "name": "WARM (1)",
    "category": "warm",
    "tag": "Ấm áp",
    "url": "/luts/lut-13-warm.png",
    "size": 17,
    "accent": "from-orange-400 to-rose-500"
  },
  {
    "id": "lut-14-warm",
    "name": "WARM (10)",
    "category": "warm",
    "tag": "Ấm áp",
    "url": "/luts/lut-14-warm.png",
    "size": 17,
    "accent": "from-orange-400 to-rose-500"
  },
  {
    "id": "lut-15-warm",
    "name": "FOODIE (1)",
    "category": "warm",
    "tag": "Ẩm thực",
    "url": "/luts/lut-15-warm.png",
    "size": 17,
    "accent": "from-orange-400 to-rose-500"
  },
  {
    "id": "lut-16-warm",
    "name": "FOODIE (10)",
    "category": "warm",
    "tag": "Ẩm thực",
    "url": "/luts/lut-16-warm.png",
    "size": 17,
    "accent": "from-orange-400 to-rose-500"
  },
  {
    "id": "lut-17-portrait",
    "name": "INSTAGRAM 01",
    "category": "portrait",
    "tag": "Instagram",
    "url": "/luts/lut-17-portrait.png",
    "size": 17,
    "accent": "from-pink-400 to-indigo-500"
  },
  {
    "id": "lut-18-portrait",
    "name": "INSTAGRAM 02",
    "category": "portrait",
    "tag": "Instagram",
    "url": "/luts/lut-18-portrait.png",
    "size": 17,
    "accent": "from-pink-400 to-indigo-500"
  },
  {
    "id": "lut-19-portrait",
    "name": "SKINTONE (1)",
    "category": "portrait",
    "tag": "Tông da",
    "url": "/luts/lut-19-portrait.png",
    "size": 17,
    "accent": "from-pink-400 to-indigo-500"
  },
  {
    "id": "lut-22-moody",
    "name": "DRAMATIC (10)",
    "category": "moody",
    "tag": "Kịch tính",
    "url": "/luts/lut-22-moody.png",
    "size": 17,
    "accent": "from-slate-600 to-zinc-900"
  },
  {
    "id": "lut-23-bw",
    "name": "BLACK AND WHITE (1)",
    "category": "bw",
    "tag": "Đen trắng",
    "url": "/luts/lut-23-bw.png",
    "size": 17,
    "accent": "from-neutral-400 to-neutral-900"
  },
  {
    "id": "lut-24-bw",
    "name": "BLACK AND WHITE (10)",
    "category": "bw",
    "tag": "Đen trắng",
    "url": "/luts/lut-24-bw.png",
    "size": 17,
    "accent": "from-neutral-400 to-neutral-900"
  }
];
