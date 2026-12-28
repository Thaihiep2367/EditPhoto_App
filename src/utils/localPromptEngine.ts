import { createDefaultAdjustments, FILTER_PRESETS } from '../constants/presets';
import { Adjustments } from '../types/editor';
import { AiColorEditResult } from './aiPromptEngine';

function normalizeVi(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd');
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, Math.round(v)));
}

/**
 * Bộ hiểu câu lệnh tiếng Việt chạy 100% cục bộ trên trình duyệt — KHÔNG cần tài khoản hay API Key.
 * Tự động nhận diện phong cách màu, ánh sáng, HSL màu riêng và làm đẹp chân dung từ câu lệnh tự nhiên.
 */
export function runLocalPromptEdit(
  userPrompt: string,
  currentAdjustments?: Adjustments
): AiColorEditResult {
  const q = normalizeVi(userPrompt);
  const adj = currentAdjustments
    ? {
        ...createDefaultAdjustments(),
        ...currentAdjustments,
        hsl: { ...createDefaultAdjustments().hsl, ...currentAdjustments.hsl },
        beauty: { ...createDefaultAdjustments().beauty, ...currentAdjustments.beauty },
        curves: { ...createDefaultAdjustments().curves, ...currentAdjustments.curves },
      }
    : createDefaultAdjustments();

  // Nhận diện mức độ (nhẹ / mạnh)
  const isLight = /(nhe|chut|it|vua phai|tu nhien|suong suong)/.test(q);
  const isStrong = /(manh|nhieu|dam|sau|cuc|rat|toi da)/.test(q);
  const mult = isLight ? 0.65 : isStrong ? 1.35 : 1.0;

  const actions: string[] = [];

  // 1. Kiểm tra có yêu cầu đặt lại / nguyên bản không
  if (/(dat lai|reset|nguyen ban|mac dinh|ban dau)/.test(q)) {
    return {
      adjustments: createDefaultAdjustments(),
      summary: 'Đã đặt lại toàn bộ thông số về ảnh nguyên bản.',
    };
  }

  // 2. Nhận diện phong cách / bộ lọc nền
  const applyBasePreset = (presetId: string, label: string) => {
    const p = FILTER_PRESETS.find((x) => x.id === presetId);
    if (!p) return;
    const pa = p.adjustments;
    const base = createDefaultAdjustments();
    (Object.keys(pa) as (keyof Adjustments)[]).forEach((k) => {
      const val = pa[k];
      if (typeof val === 'number') {
        (base as unknown as Record<string, number>)[k] = Math.round(val * Math.min(1.15, mult));
      } else if (typeof val === 'string') {
        (base as unknown as Record<string, string>)[k] = val;
      }
    });
    if (pa.hsl) base.hsl = { ...base.hsl, ...pa.hsl };
    if (pa.curves) base.curves = { ...base.curves, ...pa.curves };
    Object.assign(adj, base);
    actions.push(`áp phong cách ${label}`);
  };

  if (/(nhat ban|japan|tokyo|fuji|trong treo)/.test(q)) {
    applyBasePreset('japan-nostalgic', 'Nhật Bản trong trẻo');
  } else if (/(han quoc|korea|pastel)/.test(q)) {
    applyBasePreset('korean-pastel', 'Hàn Quốc Pastel');
  } else if (/(hoang hon|da lat|sunset|gio vang|golden)/.test(q)) {
    applyBasePreset('golden-hour', 'Hoàng hôn ấm áp');
  } else if (/(dien anh|hollywood|teal|cinema|phim chieu rap)/.test(q)) {
    applyBasePreset('teal-orange', 'Điện ảnh Teal & Orange');
  } else if (/(cyberpunk|neon|pho dem|cinestill)/.test(q)) {
    applyBasePreset('cinestill-800t', 'Phố đêm Neon');
  } else if (/(den trang|black|white|b&w|don sac|monochrome)/.test(q)) {
    applyBasePreset('ilford-hp5', 'Đen trắng cổ điển');
  } else if (/(hoai co|vintage|anh cu|retro|phim nhua|kodak|film)/.test(q)) {
    applyBasePreset('kodak-portra-400', 'Phim nhựa hoài cổ');
  } else if (/(moody|tram|u am|huyen bi|toi sau)/.test(q)) {
    applyBasePreset('dark-moody', 'Dark & Moody');
  } else if (/(ca phe|coffee|do an|am thuc|food)/.test(q)) {
    applyBasePreset('morning-coffee', 'Cà phê ấm áp');
  } else if (/(bien|du lich|mua he|ruc ro|tuoi tan)/.test(q)) {
    applyBasePreset('summer-vivid', 'Biển xanh rực rỡ');
  } else if (/(mo mang|dreamy|lang man|ao dieu)/.test(q)) {
    applyBasePreset('dreamy-soft', 'Mơ màng');
  }

  // 3. Tinh chỉnh ánh sáng
  if (/(nguoc sang|cuu sang|vung toi|nang toi)/.test(q)) {
    adj.shadows = clamp(adj.shadows + 36 * mult, -100, 100);
    adj.highlights = clamp(adj.highlights - 28 * mult, -100, 100);
    adj.exposure = clamp(adj.exposure + 12 * mult, -100, 100);
    actions.push('cứu sáng vùng tối & giữ chi tiết vùng sáng');
  } else if (/(sang hon|tang sang|lam sang|tu dong can bang)/.test(q)) {
    adj.exposure = clamp(adj.exposure + 16 * mult, -100, 100);
    adj.shadows = clamp(adj.shadows + 16 * mult, -100, 100);
    actions.push('tăng độ sáng tự nhiên');
  } else if (/(toi hon|giam sang|ha sang)/.test(q)) {
    adj.exposure = clamp(adj.exposure - 18 * mult, -100, 100);
    actions.push('giảm độ sáng');
  }

  if (/(tuong phan|contrast|sau hon)/.test(q)) {
    adj.contrast = clamp(adj.contrast + 22 * mult, -100, 100);
    actions.push('tăng tương phản');
  }
  if (/(sac net|ro net|clarity|net hon)/.test(q)) {
    adj.clarity = clamp(adj.clarity + 24 * mult, -100, 100);
    actions.push('tăng độ rõ nét chi tiết');
  }
  if (/(suong mu|dehaze|trong hon)/.test(q)) {
    adj.dehaze = clamp(adj.dehaze + 22 * mult, -100, 100);
    actions.push('khử sương mù làm trong ảnh');
  }

  // 4. Nhiệt độ màu & HSL
  if (/(am ap|am hon|nga vang|nang)/.test(q)) {
    adj.temperature = clamp(adj.temperature + 20 * mult, -100, 100);
    actions.push('tăng sắc ấm');
  } else if (/(mat lanh|lanh hon|xanh lanh)/.test(q)) {
    adj.temperature = clamp(adj.temperature - 22 * mult, -100, 100);
    actions.push('chỉnh tông lạnh mát');
  }

  if (/(la cay|cay coi|xanh la)/.test(q)) {
    adj.hsl.green = {
      hue: clamp(adj.hsl.green.hue + 20, -100, 100),
      saturation: clamp(adj.hsl.green.saturation - 32 * mult, -100, 100),
      luminance: clamp(adj.hsl.green.luminance - 8, -100, 100),
    };
    actions.push('làm dịu màu xanh lá cây');
  }
  if (/(bau troi|troi xanh|nuoc bien)/.test(q)) {
    adj.hsl.blue = {
      hue: clamp(adj.hsl.blue.hue - 6, -100, 100),
      saturation: clamp(adj.hsl.blue.saturation + 28 * mult, -100, 100),
      luminance: clamp(adj.hsl.blue.luminance - 10, -100, 100),
    };
    actions.push('tăng độ sâu màu xanh bầu trời');
  }

  // 5. Hiệu ứng phim & viền
  if (/(4 goc|bon goc|vignette|vien toi)/.test(q)) {
    adj.vignette = clamp(adj.vignette + 30 * mult, 0, 100);
    actions.push('thêm tối 4 góc');
  }
  if (/(hat phim|grain|nhieu hat)/.test(q)) {
    adj.grain = clamp(adj.grain + 26 * mult, 0, 100);
    actions.push('thêm hạt phim nhựa');
  }
  if (/(matte|mo den|fade)/.test(q)) {
    adj.fade = clamp(adj.fade + 24 * mult, 0, 100);
    actions.push('tạo hiệu ứng phim Matte');
  }

  // 6. Làm đẹp chân dung
  if (/(lam dep|min da|sang da|trang hong|chan dung|da dep|quang tham|rang)/.test(q)) {
    adj.beauty = {
      ...adj.beauty,
      skinSmooth: clamp(Math.max(adj.beauty.skinSmooth, 46 * mult), 0, 100),
      skinBrighten: clamp(Math.max(adj.beauty.skinBrighten, 30 * mult), 0, 100),
      skinRosy: clamp(Math.max(adj.beauty.skinRosy, 22 * mult), 0, 100),
      eyeWhiten: clamp(Math.max(adj.beauty.eyeWhiten, 20 * mult), 0, 100),
      blemishSoft: clamp(Math.max(adj.beauty.blemishSoft, 22 * mult), 0, 100),
      lipTint: clamp(Math.max(adj.beauty.lipTint, 18 * mult), 0, 100),
    };
    actions.push('làm mịn, sáng và hồng hào làn da');
  }

  // Nếu câu lệnh quá chung chung, tự động cân bằng đẹp
  if (actions.length === 0) {
    adj.exposure = clamp(adj.exposure + 8, -100, 100);
    adj.contrast = clamp(adj.contrast + 12, -100, 100);
    adj.highlights = clamp(adj.highlights - 16, -100, 100);
    adj.shadows = clamp(adj.shadows + 16, -100, 100);
    adj.clarity = clamp(adj.clarity + 12, -100, 100);
    adj.saturation = clamp(adj.saturation + 10, -100, 100);
    actions.push('tự động cân bằng sáng, tương phản và độ trong của ảnh');
  }

  return {
    adjustments: adj,
    summary: `Chỉnh nhanh theo từ khóa (không cần API Key): đã ${actions.join(', ')}.`,
  };
}
