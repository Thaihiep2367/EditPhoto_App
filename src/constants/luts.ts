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
    "id": "lut-01-bw",
    "name": "BLACK AND WHITE 10",
    "category": "bw",
    "tag": "Đen trắng",
    "url": "/luts/lut-01-bw.png",
    "size": 17,
    "accent": "from-neutral-400 to-neutral-900"
  },
  {
    "id": "lut-02-bw",
    "name": "BLACK AND WHITE 1",
    "category": "bw",
    "tag": "Đen trắng",
    "url": "/luts/lut-02-bw.png",
    "size": 17,
    "accent": "from-neutral-400 to-neutral-900"
  },
  {
    "id": "lut-03-film",
    "name": "BROWN AQUA 10",
    "category": "film",
    "tag": "Phim nhựa",
    "url": "/luts/lut-03-film.png",
    "size": 17,
    "accent": "from-amber-500 to-stone-700"
  },
  {
    "id": "lut-04-film",
    "name": "BROWN AQUA 1",
    "category": "film",
    "tag": "Phim nhựa",
    "url": "/luts/lut-04-film.png",
    "size": 17,
    "accent": "from-amber-500 to-stone-700"
  },
  {
    "id": "lut-05-cinema",
    "name": "CINEMATIC 10",
    "category": "cinema",
    "tag": "Điện ảnh",
    "url": "/luts/lut-05-cinema.png",
    "size": 17,
    "accent": "from-cyan-600 to-orange-500"
  },
  {
    "id": "lut-06-cinema",
    "name": "CINEMATIC 1",
    "category": "cinema",
    "tag": "Điện ảnh",
    "url": "/luts/lut-06-cinema.png",
    "size": 17,
    "accent": "from-cyan-600 to-orange-500"
  },
  {
    "id": "lut-07-cinema",
    "name": "CITY 01",
    "category": "cinema",
    "tag": "Điện ảnh",
    "url": "/luts/lut-07-cinema.png",
    "size": 17,
    "accent": "from-cyan-600 to-orange-500"
  },
  {
    "id": "lut-08-cinema",
    "name": "CITY 02",
    "category": "cinema",
    "tag": "Điện ảnh",
    "url": "/luts/lut-08-cinema.png",
    "size": 17,
    "accent": "from-cyan-600 to-orange-500"
  },
  {
    "id": "lut-09-moody",
    "name": "DRAMATIC 10",
    "category": "moody",
    "tag": "Kịch tính",
    "url": "/luts/lut-09-moody.png",
    "size": 17,
    "accent": "from-slate-600 to-zinc-900"
  },
  {
    "id": "lut-10-portrait",
    "name": "FASHION 10",
    "category": "portrait",
    "tag": "Chân dung / IG",
    "url": "/luts/lut-10-portrait.png",
    "size": 17,
    "accent": "from-pink-400 to-indigo-500"
  },
  {
    "id": "lut-11-film",
    "name": "FILM LOOK 10",
    "category": "film",
    "tag": "Phim nhựa",
    "url": "/luts/lut-11-film.png",
    "size": 17,
    "accent": "from-amber-500 to-stone-700"
  },
  {
    "id": "lut-12-film",
    "name": "FILM LOOK 1",
    "category": "film",
    "tag": "Phim nhựa",
    "url": "/luts/lut-12-film.png",
    "size": 17,
    "accent": "from-amber-500 to-stone-700"
  },
  {
    "id": "lut-13-warm",
    "name": "FOODIE 10",
    "category": "warm",
    "tag": "Ấm / Lãng mạn",
    "url": "/luts/lut-13-warm.png",
    "size": 17,
    "accent": "from-orange-400 to-rose-500"
  },
  {
    "id": "lut-14-warm",
    "name": "FOODIE 1",
    "category": "warm",
    "tag": "Ấm / Lãng mạn",
    "url": "/luts/lut-14-warm.png",
    "size": 17,
    "accent": "from-orange-400 to-rose-500"
  },
  {
    "id": "lut-15-nature",
    "name": "FOREST 10",
    "category": "nature",
    "tag": "Thiên nhiên",
    "url": "/luts/lut-15-nature.png",
    "size": 17,
    "accent": "from-emerald-500 to-teal-700"
  },
  {
    "id": "lut-16-nature",
    "name": "FOREST 1",
    "category": "nature",
    "tag": "Thiên nhiên",
    "url": "/luts/lut-16-nature.png",
    "size": 17,
    "accent": "from-emerald-500 to-teal-700"
  },
  {
    "id": "lut-17-cinema",
    "name": "HDR 10",
    "category": "cinema",
    "tag": "Điện ảnh",
    "url": "/luts/lut-17-cinema.png",
    "size": 17,
    "accent": "from-cyan-600 to-orange-500"
  },
  {
    "id": "lut-18-cinema",
    "name": "HDR 1",
    "category": "cinema",
    "tag": "Điện ảnh",
    "url": "/luts/lut-18-cinema.png",
    "size": 17,
    "accent": "from-cyan-600 to-orange-500"
  },
  {
    "id": "lut-19-cinema",
    "name": "HOLLYWOOD 10",
    "category": "cinema",
    "tag": "Điện ảnh",
    "url": "/luts/lut-19-cinema.png",
    "size": 17,
    "accent": "from-cyan-600 to-orange-500"
  },
  {
    "id": "lut-20-cinema",
    "name": "HOLLYWOOD 1",
    "category": "cinema",
    "tag": "Điện ảnh",
    "url": "/luts/lut-20-cinema.png",
    "size": 17,
    "accent": "from-cyan-600 to-orange-500"
  },
  {
    "id": "lut-21-portrait",
    "name": "INSTAGRAM 01",
    "category": "portrait",
    "tag": "Chân dung / IG",
    "url": "/luts/lut-21-portrait.png",
    "size": 17,
    "accent": "from-pink-400 to-indigo-500"
  },
  {
    "id": "lut-22-portrait",
    "name": "INSTAGRAM 02",
    "category": "portrait",
    "tag": "Chân dung / IG",
    "url": "/luts/lut-22-portrait.png",
    "size": 17,
    "accent": "from-pink-400 to-indigo-500"
  },
  {
    "id": "lut-23-nature",
    "name": "LANDSCAPE 10",
    "category": "nature",
    "tag": "Thiên nhiên",
    "url": "/luts/lut-23-nature.png",
    "size": 17,
    "accent": "from-emerald-500 to-teal-700"
  },
  {
    "id": "lut-24-nature",
    "name": "LANDSCAPE 1",
    "category": "nature",
    "tag": "Thiên nhiên",
    "url": "/luts/lut-24-nature.png",
    "size": 17,
    "accent": "from-emerald-500 to-teal-700"
  },
  {
    "id": "lut-25-cinema",
    "name": "ORANGE TEAL 01",
    "category": "cinema",
    "tag": "Điện ảnh",
    "url": "/luts/lut-25-cinema.png",
    "size": 17,
    "accent": "from-cyan-600 to-orange-500"
  },
  {
    "id": "lut-26-cinema",
    "name": "ORANGE TEAL 02",
    "category": "cinema",
    "tag": "Điện ảnh",
    "url": "/luts/lut-26-cinema.png",
    "size": 17,
    "accent": "from-cyan-600 to-orange-500"
  },
  {
    "id": "lut-27-portrait",
    "name": "SKINTONE 1",
    "category": "portrait",
    "tag": "Chân dung / IG",
    "url": "/luts/lut-27-portrait.png",
    "size": 17,
    "accent": "from-pink-400 to-indigo-500"
  },
  {
    "id": "lut-28-warm",
    "name": "SUNSET 01",
    "category": "warm",
    "tag": "Ấm / Lãng mạn",
    "url": "/luts/lut-28-warm.png",
    "size": 17,
    "accent": "from-orange-400 to-rose-500"
  },
  {
    "id": "lut-29-warm",
    "name": "SUNSET 02",
    "category": "warm",
    "tag": "Ấm / Lãng mạn",
    "url": "/luts/lut-29-warm.png",
    "size": 17,
    "accent": "from-orange-400 to-rose-500"
  },
  {
    "id": "lut-30-warm",
    "name": "THE ROMANCE 01",
    "category": "warm",
    "tag": "Ấm / Lãng mạn",
    "url": "/luts/lut-30-warm.png",
    "size": 17,
    "accent": "from-orange-400 to-rose-500"
  },
  {
    "id": "lut-31-warm",
    "name": "THE ROMANCE 02",
    "category": "warm",
    "tag": "Ấm / Lãng mạn",
    "url": "/luts/lut-31-warm.png",
    "size": 17,
    "accent": "from-orange-400 to-rose-500"
  },
  {
    "id": "lut-32-film",
    "name": "VINTAGE 01",
    "category": "film",
    "tag": "Phim nhựa",
    "url": "/luts/lut-32-film.png",
    "size": 17,
    "accent": "from-amber-500 to-stone-700"
  },
  {
    "id": "lut-33-film",
    "name": "VINTAGE 02",
    "category": "film",
    "tag": "Phim nhựa",
    "url": "/luts/lut-33-film.png",
    "size": 17,
    "accent": "from-amber-500 to-stone-700"
  },
  {
    "id": "lut-34-warm",
    "name": "WARM 10",
    "category": "warm",
    "tag": "Ấm / Lãng mạn",
    "url": "/luts/lut-34-warm.png",
    "size": 17,
    "accent": "from-orange-400 to-rose-500"
  },
  {
    "id": "lut-35-warm",
    "name": "WARM 1",
    "category": "warm",
    "tag": "Ấm / Lãng mạn",
    "url": "/luts/lut-35-warm.png",
    "size": 17,
    "accent": "from-orange-400 to-rose-500"
  },
  {
    "id": "lut-36-portrait",
    "name": "WEDDING 10",
    "category": "portrait",
    "tag": "Chân dung / IG",
    "url": "/luts/lut-36-portrait.png",
    "size": 17,
    "accent": "from-pink-400 to-indigo-500"
  },
  {
    "id": "lut-37-portrait",
    "name": "WEDDING 1",
    "category": "portrait",
    "tag": "Chân dung / IG",
    "url": "/luts/lut-37-portrait.png",
    "size": 17,
    "accent": "from-pink-400 to-indigo-500"
  },
  {
    "id": "lut-38-nature",
    "name": "WINTER 10",
    "category": "nature",
    "tag": "Thiên nhiên",
    "url": "/luts/lut-38-nature.png",
    "size": 17,
    "accent": "from-emerald-500 to-teal-700"
  },
  {
    "id": "lut-39-nature",
    "name": "WINTER 1",
    "category": "nature",
    "tag": "Thiên nhiên",
    "url": "/luts/lut-39-nature.png",
    "size": 17,
    "accent": "from-emerald-500 to-teal-700"
  }
];
