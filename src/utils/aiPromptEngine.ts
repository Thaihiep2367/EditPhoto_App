import { createDefaultAdjustments } from '../constants/presets';
import { Adjustments, BeautySettings, HslColorKey } from '../types/editor';

const API_KEY_STORAGE = 'lumina-gemini-api-key';
const COLOR_MODEL_STORAGE = 'lumina-gemini-color-model';
const IMAGE_MODEL_STORAGE = 'lumina-gemini-image-model';

export const DEFAULT_COLOR_MODEL = 'gemini-3.5-flash-lite';
export const DEFAULT_IMAGE_MODEL = 'gemini-2.5-flash-image';

const DEPRECATED_MODELS = new Set(['gemini-2.5-flash', 'gemini-1.5-flash', 'gemini-1.5-pro']);

export function getSavedGeminiKey(): string {
  try {
    return localStorage.getItem(API_KEY_STORAGE) || '';
  } catch {
    return '';
  }
}

export function saveGeminiKey(key: string): void {
  try {
    localStorage.setItem(API_KEY_STORAGE, key.trim());
  } catch {
    // ignore
  }
}

export function getSavedModels(): { colorModel: string; imageModel: string } {
  try {
    const savedColor = localStorage.getItem(COLOR_MODEL_STORAGE) || DEFAULT_COLOR_MODEL;
    const colorModel = DEPRECATED_MODELS.has(savedColor) ? DEFAULT_COLOR_MODEL : savedColor;
    const imageModel = localStorage.getItem(IMAGE_MODEL_STORAGE) || DEFAULT_IMAGE_MODEL;
    return { colorModel, imageModel };
  } catch {
    return { colorModel: DEFAULT_COLOR_MODEL, imageModel: DEFAULT_IMAGE_MODEL };
  }
}

export async function listAvailableGeminiModels(apiKey: string): Promise<string[]> {
  if (!apiKey.trim()) return [];
  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey.trim())}`
  );
  if (!res.ok) return [];
  const data = await res.json();
  const models: Array<{ name?: string; supportedGenerationMethods?: string[] }> = data?.models ?? [];
  return models
    .filter((m) => m.supportedGenerationMethods?.includes('generateContent'))
    .map((m) => (m.name || '').replace(/^models\//, ''))
    .filter((name) => name.includes('gemini'));
}

export function saveModels(colorModel: string, imageModel: string): void {
  try {
    if (colorModel.trim()) localStorage.setItem(COLOR_MODEL_STORAGE, colorModel.trim());
    if (imageModel.trim()) localStorage.setItem(IMAGE_MODEL_STORAGE, imageModel.trim());
  } catch {
    // ignore
  }
}

/**
 * Thu nhỏ ảnh về tối đa maxEdge px dạng JPEG base64 (không gồm prefix data:) để gửi API nhanh & tiết kiệm token
 */
async function prepareImageBase64(
  imageSrc: string,
  maxEdge: number
): Promise<{ base64: string; mimeType: string }> {
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.crossOrigin = 'anonymous';
    el.onload = () => resolve(el);
    el.onerror = reject;
    el.src = imageSrc;
  });

  const scale = Math.min(1, maxEdge / Math.max(img.naturalWidth, img.naturalHeight));
  const w = Math.max(1, Math.round(img.naturalWidth * scale));
  const h = Math.max(1, Math.round(img.naturalHeight * scale));

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Không tạo được canvas xử lý ảnh.');
  ctx.drawImage(img, 0, 0, w, h);

  const dataUrl = canvas.toDataURL('image/jpeg', 0.88);
  const base64 = dataUrl.split(',')[1] || '';
  return { base64, mimeType: 'image/jpeg' };
}

function clamp(n: unknown, min: number, max: number, fallback = 0): number {
  const v = typeof n === 'number' ? n : Number(n);
  if (!Number.isFinite(v)) return fallback;
  return Math.max(min, Math.min(max, Math.round(v)));
}

export interface AiColorEditResult {
  adjustments: Adjustments;
  summary: string;
  remainingQuota?: number | null;
}

const HSL_KEYS: HslColorKey[] = [
  'red',
  'orange',
  'yellow',
  'green',
  'aqua',
  'blue',
  'purple',
  'magenta',
];

/**
 * Phân tích chuỗi JSON phản hồi từ Gemini thành bộ Adjustments an toàn & hợp lệ
 */
export function parseAiAdjustmentsJson(
  rawText: string,
  baseAdjustments?: Adjustments
): AiColorEditResult {
  // Bóc JSON kể cả khi model bọc trong ```json ... ```
  const cleaned = rawText
    .replace(/```json\s*/gi, '')
    .replace(/```\s*/g, '')
    .trim();

  const firstBrace = cleaned.indexOf('{');
  const lastBrace = cleaned.lastIndexOf('}');
  if (firstBrace === -1 || lastBrace === -1 || lastBrace <= firstBrace) {
    throw new Error('AI không trả về định dạng JSON hợp lệ. Hãy thử lại.');
  }

  const parsed = JSON.parse(cleaned.slice(firstBrace, lastBrace + 1)) as Record<string, unknown>;
  const base = baseAdjustments
    ? {
        ...createDefaultAdjustments(),
        ...baseAdjustments,
        hsl: { ...createDefaultAdjustments().hsl, ...baseAdjustments.hsl },
        beauty: { ...createDefaultAdjustments().beauty, ...baseAdjustments.beauty },
        curves: { ...createDefaultAdjustments().curves, ...baseAdjustments.curves },
      }
    : createDefaultAdjustments();

  const numFields: { key: keyof Adjustments; min: number; max: number }[] = [
    { key: 'exposure', min: -100, max: 100 },
    { key: 'brightness', min: -100, max: 100 },
    { key: 'contrast', min: -100, max: 100 },
    { key: 'highlights', min: -100, max: 100 },
    { key: 'shadows', min: -100, max: 100 },
    { key: 'whites', min: -100, max: 100 },
    { key: 'blacks', min: -100, max: 100 },
    { key: 'clarity', min: -100, max: 100 },
    { key: 'dehaze', min: -100, max: 100 },
    { key: 'temperature', min: -100, max: 100 },
    { key: 'tint', min: -100, max: 100 },
    { key: 'saturation', min: -100, max: 100 },
    { key: 'hue', min: -180, max: 180 },
    { key: 'fade', min: 0, max: 100 },
    { key: 'grain', min: 0, max: 100 },
    { key: 'vignette', min: 0, max: 100 },
    { key: 'sepia', min: 0, max: 100 },
    { key: 'grayscale', min: 0, max: 100 },
    { key: 'shadowStrength', min: 0, max: 80 },
    { key: 'highlightStrength', min: 0, max: 80 },
  ];

  for (const f of numFields) {
    if (parsed[f.key] !== undefined) {
      (base as unknown as Record<string, number>)[f.key] = clamp(
        parsed[f.key],
        f.min,
        f.max
      );
    }
  }

  if (typeof parsed.shadowColor === 'string' && /^#[0-9a-f]{6}$/i.test(parsed.shadowColor)) {
    base.shadowColor = parsed.shadowColor;
  }
  if (typeof parsed.highlightColor === 'string' && /^#[0-9a-f]{6}$/i.test(parsed.highlightColor)) {
    base.highlightColor = parsed.highlightColor;
  }

  if (parsed.hsl && typeof parsed.hsl === 'object') {
    const rawHsl = parsed.hsl as Record<string, Record<string, unknown>>;
    for (const k of HSL_KEYS) {
      const ch = rawHsl[k];
      if (ch && typeof ch === 'object') {
        base.hsl[k] = {
          hue: clamp(ch.hue, -100, 100, 0),
          saturation: clamp(ch.saturation, -100, 100, 0),
          luminance: clamp(ch.luminance, -100, 100, 0),
        };
      }
    }
  }

  if (parsed.beauty && typeof parsed.beauty === 'object') {
    const rb = parsed.beauty as Partial<Record<keyof BeautySettings, unknown>>;
    base.beauty = {
      skinSmooth: clamp(rb.skinSmooth, 0, 100, 0),
      skinBrighten: clamp(rb.skinBrighten, 0, 100, 0),
      skinRosy: clamp(rb.skinRosy, 0, 100, 0),
      eyeWhiten: clamp(rb.eyeWhiten, 0, 100, 0),
      blemishSoft: clamp(rb.blemishSoft, 0, 100, 0),
      lipTint: clamp(rb.lipTint, 0, 100, 0),
      lipColor:
        typeof rb.lipColor === 'string' && /^#[0-9a-f]{6}$/i.test(rb.lipColor)
          ? rb.lipColor
          : '#d94668',
    };
  }

  const summary =
    typeof parsed.summary === 'string' && parsed.summary.trim()
      ? parsed.summary.trim()
      : 'AI đã tự động phân tích ảnh và áp dụng thông số màu phù hợp.';

  return { adjustments: base, summary };
}

async function callGeminiGenerateContent(
  apiKey: string,
  model: string,
  payload: unknown
): Promise<Response | null> {
  if (apiKey.trim()) {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model.trim())}:generateContent?key=${encodeURIComponent(apiKey.trim())}`;
    return fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
  }

  // Không có key người dùng -> thử gọi Cloudflare Pages Function ẩn key (/api/ai-prompt)
  try {
    const proxyRes = await fetch('/api/ai-prompt', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: model.trim(), payload }),
    });
    if (proxyRes.status === 404 || proxyRes.status === 503) {
      return null; // chưa cấu hình key phía server -> fallback AI cục bộ
    }
    return proxyRes;
  } catch {
    return null;
  }
}

/**
 * Chế độ 1: AI phân tích ảnh + câu lệnh và trả về bộ thông số chỉnh màu & làm đẹp không phá gốc
 * Trả về null nếu không có cả key cá nhân lẫn key server (để caller dùng AI cục bộ không cần key).
 */
export async function runGeminiColorEdit(
  apiKey: string,
  imageSrc: string,
  userPrompt: string,
  model = DEFAULT_COLOR_MODEL
): Promise<AiColorEditResult | null> {
  const { base64, mimeType } = await prepareImageBase64(imageSrc, 768);

  const systemInstruction = `Bạn là chuyên gia chỉnh màu ảnh Lightroom & retouch chân dung.
Hãy phân tích bức ảnh được gửi kèm và yêu cầu của người dùng, sau đó trả về DUY NHẤT một đối tượng JSON hợp lệ (không thêm markdown thừa) theo schema sau:
{
  "summary": "Giải thích ngắn gọn bằng tiếng Việt (1-2 câu) bạn đã chỉnh gì cho ảnh",
  "exposure": number (-100..100),
  "contrast": number (-100..100),
  "highlights": number (-100..100),
  "shadows": number (-100..100),
  "whites": number (-100..100),
  "blacks": number (-100..100),
  "clarity": number (-100..100),
  "dehaze": number (-100..100),
  "temperature": number (-100..100, dương=ấm, âm=lạnh),
  "tint": number (-100..100, dương=hồng, âm=xanh lá),
  "saturation": number (-100..100),
  "fade": number (0..100),
  "grain": number (0..100),
  "vignette": number (0..100),
  "grayscale": number (0..100),
  "sepia": number (0..100),
  "shadowColor": "#rrggbb",
  "shadowStrength": number (0..60),
  "highlightColor": "#rrggbb",
  "highlightStrength": number (0..60),
  "hsl": {
    "red": { "hue": 0, "saturation": 0, "luminance": 0 },
    "orange": { "hue": 0, "saturation": 0, "luminance": 0 },
    "yellow": { "hue": 0, "saturation": 0, "luminance": 0 },
    "green": { "hue": 0, "saturation": 0, "luminance": 0 },
    "aqua": { "hue": 0, "saturation": 0, "luminance": 0 },
    "blue": { "hue": 0, "saturation": 0, "luminance": 0 },
    "purple": { "hue": 0, "saturation": 0, "luminance": 0 },
    "magenta": { "hue": 0, "saturation": 0, "luminance": 0 }
  },
  "beauty": {
    "skinSmooth": number (0..100),
    "skinBrighten": number (0..100),
    "skinRosy": number (0..100),
    "eyeWhiten": number (0..100),
    "blemishSoft": number (0..100)
  }
}
Lưu ý: Chỉ chỉnh thông số vừa phải, thẩm mỹ tự nhiên, tránh cháy sáng hoặc bệt màu. Nếu ảnh có người và người dùng yêu cầu làm đẹp, hãy bật beauty phù hợp.`;

  const payload = {
    contents: [
      {
        role: 'user',
        parts: [
          { text: `${systemInstruction}\n\nYêu cầu của người dùng: "${userPrompt.trim()}"` },
          { inlineData: { mimeType, data: base64 } },
        ],
      },
    ],
    generationConfig: {
      temperature: 0.35,
      responseMimeType: 'application/json',
    },
  };

  const res = await callGeminiGenerateContent(apiKey, model, payload);
  if (!res) return null;

  if (!res.ok) {
    const errJson = await res.json().catch(() => null);
    const msg =
      errJson?.error?.message ||
      (typeof errJson?.error === 'string' ? errJson.error : null) ||
      `Lỗi Gemini API (${res.status})`;
    throw new Error(msg);
  }

  const remainingHeader = res.headers.get('X-RateLimit-Remaining');
  const remainingQuota =
    remainingHeader !== null && Number.isFinite(Number(remainingHeader))
      ? Number(remainingHeader)
      : null;

  const data = await res.json();
  const text: string =
    data?.candidates?.[0]?.content?.parts
      ?.map((p: { text?: string }) => p.text || '')
      .join('\n') || '';

  if (!text) {
    throw new Error('Gemini không trả về nội dung. Vui lòng thử lại với câu lệnh rõ hơn.');
  }

  const parsed = parseAiAdjustmentsJson(text);
  return { ...parsed, remainingQuota };
}

/**
 * Chế độ 2: AI biến đổi trực tiếp nội dung ảnh bằng Gemini Image Generation (thay nền, thêm chi tiết, đổi phong cách...)
 */
export async function runGeminiImageEdit(
  apiKey: string,
  imageSrc: string,
  userPrompt: string,
  model = DEFAULT_IMAGE_MODEL
): Promise<{ dataUrl: string; summary: string; remainingQuota?: number | null }> {
  const { base64, mimeType } = await prepareImageBase64(imageSrc, 1280);
  const payload = {
    contents: [
      {
        role: 'user',
        parts: [
          {
            text: `Edit the attached photo naturally and realistically according to this instruction (keep original subject identity, lighting consistency, and framing unless asked to change): ${userPrompt.trim()}`,
          },
          { inlineData: { mimeType, data: base64 } },
        ],
      },
    ],
    generationConfig: {
      responseModalities: ['TEXT', 'IMAGE'],
    },
  };

  const res = await callGeminiGenerateContent(apiKey, model, payload);
  if (!res) {
    throw new Error(
      'Chế độ "Sửa nội dung ảnh" cần Gemini API Key (bấm biểu tượng bánh răng góc trên để nhập, hoặc cấu hình GEMINI_API_KEY trên Cloudflare). Chế độ "Chỉnh màu & Da" dùng được ngay không cần Key!'
    );
  }

  if (!res.ok) {
    const errJson = await res.json().catch(() => null);
    const msg =
      errJson?.error?.message ||
      (typeof errJson?.error === 'string' ? errJson.error : null) ||
      `Lỗi Gemini Image API (${res.status})`;
    throw new Error(msg);
  }

  const remainingHeader = res.headers.get('X-RateLimit-Remaining');
  const remainingQuota =
    remainingHeader !== null && Number.isFinite(Number(remainingHeader))
      ? Number(remainingHeader)
      : null;

  const data = await res.json();
  const parts: Array<{
    text?: string;
    inlineData?: { mimeType?: string; data?: string };
    inline_data?: { mime_type?: string; data?: string };
  }> = data?.candidates?.[0]?.content?.parts ?? [];

  let outDataUrl = '';
  let outText = '';

  for (const part of parts) {
    if (part.text) outText += part.text + ' ';
    const inline = part.inlineData ?? part.inline_data;
    if (inline?.data) {
      const mime =
        ('mimeType' in inline && inline.mimeType) ||
        ('mime_type' in inline && inline.mime_type) ||
        'image/png';
      outDataUrl = `data:${mime};base64,${inline.data}`;
    }
  }

  if (!outDataUrl) {
    throw new Error(
      outText.trim() ||
        'Model không trả về ảnh (hãy kiểm tra model hỗ trợ tạo/sửa ảnh như gemini-2.5-flash-image hoặc thử câu lệnh khác).'
    );
  }

  return {
    dataUrl: outDataUrl,
    summary: outText.trim() || 'AI đã chỉnh sửa ảnh trực tiếp theo câu lệnh của bạn!',
    remainingQuota,
  };
}
