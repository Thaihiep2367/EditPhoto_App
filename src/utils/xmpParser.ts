import { createDefaultHsl } from '../constants/presets';
import { Adjustments, CurvePoint, FilterPreset, HslColorKey } from '../types/editor';
import { createDefaultCurves } from './curveLut';

function hslToHex(h: number, s: number, l: number): string {
  const hue = ((h % 360) + 360) % 360;
  const sat = Math.max(0, Math.min(100, s)) / 100;
  const lig = Math.max(0, Math.min(100, l)) / 100;
  const c = (1 - Math.abs(2 * lig - 1)) * sat;
  const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
  const m = lig - c / 2;
  let r = 0, g = 0, b = 0;
  if (hue < 60) [r, g, b] = [c, x, 0];
  else if (hue < 120) [r, g, b] = [x, c, 0];
  else if (hue < 180) [r, g, b] = [0, c, x];
  else if (hue < 240) [r, g, b] = [0, x, c];
  else if (hue < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  const toHex = (n: number) =>
    Math.round((n + m) * 255)
      .toString(16)
      .padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

function readAttr(xml: string, name: string): number | null {
  const attrRegex = new RegExp(`crs:${name}="([^"]+)"`, 'i');
  const tagRegex = new RegExp(`<crs:${name}>([^<]+)</crs:${name}>`, 'i');
  const m = xml.match(attrRegex) ?? xml.match(tagRegex);
  if (!m) return null;
  const num = parseFloat(m[1]);
  return Number.isFinite(num) ? num : null;
}

function readCurveTag(xml: string, tagName: string): CurvePoint[] | null {
  const blockRegex = new RegExp(`<crs:${tagName}>([\\s\\S]*?)</crs:${tagName}>`, 'i');
  const block = xml.match(blockRegex)?.[1];
  if (!block) return null;

  const points: CurvePoint[] = [];
  const liRegex = /<rdf:li>\s*([0-9.]+)\s*,\s*([0-9.]+)\s*<\/rdf:li>/gi;
  let match: RegExpExecArray | null;
  while ((match = liRegex.exec(block)) !== null) {
    const x = parseFloat(match[1]);
    const y = parseFloat(match[2]);
    if (Number.isFinite(x) && Number.isFinite(y)) {
      points.push({ x: clamp(x, 0, 255), y: clamp(y, 0, 255) });
    }
  }
  return points.length >= 2 ? points : null;
}

function clamp(v: number, min: number, max: number) {
  return Math.max(min, Math.min(max, Math.round(v)));
}

const XMP_HSL_MAP: { key: HslColorKey; xmpName: string }[] = [
  { key: 'red', xmpName: 'Red' },
  { key: 'orange', xmpName: 'Orange' },
  { key: 'yellow', xmpName: 'Yellow' },
  { key: 'green', xmpName: 'Green' },
  { key: 'aqua', xmpName: 'Aqua' },
  { key: 'blue', xmpName: 'Blue' },
  { key: 'purple', xmpName: 'Purple' },
  { key: 'magenta', xmpName: 'Magenta' },
];

export function parseLightroomXmp(xmlText: string, fileName: string): FilterPreset {
  const nameFromXml =
    xmlText.match(/<crs:Name>[\s\S]*?<rdf:li[^>]*>([^<]+)<\/rdf:li>/i)?.[1]?.trim() ??
    xmlText.match(/<rdf:li[^>]*>([^<,]+)<\/rdf:li>/i)?.[1]?.trim();
  const cleanFileName = fileName.replace(/\.xmp$/i, '').replace(/[_-]+/g, ' ').trim();
  const name =
    (nameFromXml && nameFromXml.length <= 36 ? nameFromXml : cleanFileName) ||
    'Preset Lightroom';

  const adj: Partial<Adjustments> = {};

  const exposure = readAttr(xmlText, 'Exposure2012');
  if (exposure !== null) adj.exposure = clamp(exposure * 38, -100, 100);

  const contrast = readAttr(xmlText, 'Contrast2012');
  if (contrast !== null) adj.contrast = clamp(contrast * 0.85, -100, 100);

  const highlights = readAttr(xmlText, 'Highlights2012');
  if (highlights !== null) adj.highlights = clamp(highlights * 0.9, -100, 100);

  const shadows = readAttr(xmlText, 'Shadows2012');
  if (shadows !== null) adj.shadows = clamp(shadows * 0.9, -100, 100);

  const whites = readAttr(xmlText, 'Whites2012');
  if (whites !== null) adj.whites = clamp(whites * 0.9, -100, 100);

  const blacks = readAttr(xmlText, 'Blacks2012');
  if (blacks !== null) adj.blacks = clamp(blacks * 0.9, -100, 100);

  const clarity = readAttr(xmlText, 'Clarity2012');
  if (clarity !== null) adj.clarity = clamp(clarity * 0.9, -100, 100);

  const dehaze = readAttr(xmlText, 'Dehaze');
  if (dehaze !== null) adj.dehaze = clamp(dehaze * 0.9, -100, 100);

  const sat = readAttr(xmlText, 'Saturation');
  const vib = readAttr(xmlText, 'Vibrance');
  if (sat !== null || vib !== null) {
    adj.saturation = clamp((sat ?? 0) * 0.85 + (vib ?? 0) * 0.45, -100, 100);
  }

  const temp = readAttr(xmlText, 'IncrementalTemperature') ?? readAttr(xmlText, 'Temperature');
  if (temp !== null) {
    const normalized = temp > 500 ? (temp - 5500) / 55 : temp;
    adj.temperature = clamp(normalized, -100, 100);
  }

  const tint = readAttr(xmlText, 'IncrementalTint') ?? readAttr(xmlText, 'Tint');
  if (tint !== null) adj.tint = clamp(tint * 0.9, -100, 100);

  const vignette = readAttr(xmlText, 'PostCropVignetteAmount');
  if (vignette !== null && vignette < 0) {
    adj.vignette = clamp(Math.abs(vignette) * 0.9, 0, 100);
  }

  const grain = readAttr(xmlText, 'GrainAmount');
  if (grain !== null && grain > 0) {
    adj.grain = clamp(grain * 0.8, 0, 100);
  }

  if (/crs:ConvertToGrayscale="True"/i.test(xmlText)) {
    adj.grayscale = 100;
  }

  const shHue = readAttr(xmlText, 'SplitToningShadowHue') ?? readAttr(xmlText, 'ColorGradeShadowHue');
  const shSat = readAttr(xmlText, 'SplitToningShadowSaturation') ?? readAttr(xmlText, 'ColorGradeShadowSat');
  if (shHue !== null && shSat !== null && shSat > 0) {
    adj.shadowColor = hslToHex(shHue, 75, 45);
    adj.shadowStrength = clamp(shSat * 1.1, 0, 80);
  }

  const hiHue = readAttr(xmlText, 'SplitToningHighlightHue') ?? readAttr(xmlText, 'ColorGradeHighlightHue');
  const hiSat = readAttr(xmlText, 'SplitToningHighlightSaturation') ?? readAttr(xmlText, 'ColorGradeHighlightSat');
  if (hiHue !== null && hiSat !== null && hiSat > 0) {
    adj.highlightColor = hslToHex(hiHue, 80, 58);
    adj.highlightStrength = clamp(hiSat * 1.1, 0, 80);
  }

  const hsl = createDefaultHsl();
  let hasHsl = false;
  for (const { key, xmpName } of XMP_HSL_MAP) {
    const h = readAttr(xmlText, `HueAdjustment${xmpName}`);
    const s = readAttr(xmlText, `SaturationAdjustment${xmpName}`);
    const l = readAttr(xmlText, `LuminanceAdjustment${xmpName}`);
    if (h !== null && h !== 0) { hsl[key].hue = clamp(h, -100, 100); hasHsl = true; }
    if (s !== null && s !== 0) { hsl[key].saturation = clamp(s, -100, 100); hasHsl = true; }
    if (l !== null && l !== 0) { hsl[key].luminance = clamp(l, -100, 100); hasHsl = true; }
  }
  if (hasHsl) adj.hsl = hsl;

  const curves = createDefaultCurves();
  let hasCurve = false;
  const rgbCurve = readCurveTag(xmlText, 'ToneCurvePV2012');
  const rCurve = readCurveTag(xmlText, 'ToneCurvePV2012Red');
  const gCurve = readCurveTag(xmlText, 'ToneCurvePV2012Green');
  const bCurve = readCurveTag(xmlText, 'ToneCurvePV2012Blue');
  if (rgbCurve) { curves.rgb = rgbCurve; hasCurve = true; }
  if (rCurve) { curves.r = rCurve; hasCurve = true; }
  if (gCurve) { curves.g = gCurve; hasCurve = true; }
  if (bCurve) { curves.b = bCurve; hasCurve = true; }
  if (hasCurve) adj.curves = curves;

  return {
    id: `xmp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name,
    category: 'custom',
    description: 'Nhập từ file Lightroom (.xmp)',
    accent: 'from-indigo-500 to-cyan-500',
    adjustments: adj,
  };
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatCurveSeq(tagName: string, pts: CurvePoint[]): string {
  if (!pts || pts.length < 2) return '';
  const items = pts.map((p) => `      <rdf:li>${Math.round(p.x)}, ${Math.round(p.y)}</rdf:li>`).join('\n');
  return `    <crs:${tagName}>\n     <rdf:Seq>\n${items}\n     </rdf:Seq>\n    </crs:${tagName}>`;
}

/**
 * Xuất thông số chỉnh màu hiện tại ra file Adobe Lightroom Preset (.xmp)
 */
export function exportPresetToXmp(presetName: string, adj: Adjustments): string {
  const attrs: string[] = [
    'crs:Version="15.0"',
    'crs:ProcessVersion="11.0"',
    `crs:Exposure2012="${(adj.exposure / 38).toFixed(2)}"`,
    `crs:Contrast2012="${Math.round(adj.contrast / 0.85)}"`,
    `crs:Highlights2012="${Math.round(adj.highlights / 0.9)}"`,
    `crs:Shadows2012="${Math.round(adj.shadows / 0.9)}"`,
    `crs:Whites2012="${Math.round(adj.whites / 0.9)}"`,
    `crs:Blacks2012="${Math.round(adj.blacks / 0.9)}"`,
    `crs:Clarity2012="${Math.round(adj.clarity / 0.9)}"`,
    `crs:Dehaze="${Math.round(adj.dehaze / 0.9)}"`,
    `crs:Saturation="${Math.round(adj.saturation / 0.85)}"`,
    `crs:IncrementalTemperature="${Math.round(adj.temperature)}"`,
    `crs:IncrementalTint="${Math.round(adj.tint / 0.9)}"`,
    `crs:PostCropVignetteAmount="${adj.vignette > 0 ? -Math.round(adj.vignette / 0.9) : 0}"`,
    `crs:GrainAmount="${Math.round(adj.grain / 0.8)}"`,
    `crs:ConvertToGrayscale="${adj.grayscale >= 50 ? 'True' : 'False'}"`,
  ];

  for (const { key, xmpName } of XMP_HSL_MAP) {
    const ch = adj.hsl[key];
    if (ch.hue !== 0) attrs.push(`crs:HueAdjustment${xmpName}="${Math.round(ch.hue)}"`);
    if (ch.saturation !== 0) attrs.push(`crs:SaturationAdjustment${xmpName}="${Math.round(ch.saturation)}"`);
    if (ch.luminance !== 0) attrs.push(`crs:LuminanceAdjustment${xmpName}="${Math.round(ch.luminance)}"`);
  }

  const curveBlocks = [
    formatCurveSeq('ToneCurvePV2012', adj.curves.rgb),
    formatCurveSeq('ToneCurvePV2012Red', adj.curves.r),
    formatCurveSeq('ToneCurvePV2012Green', adj.curves.g),
    formatCurveSeq('ToneCurvePV2012Blue', adj.curves.b),
  ]
    .filter(Boolean)
    .join('\n');

  return `<x:xmpmeta xmlns:x="adobe:ns:meta/" x:xmptk="Lumina Studio">
 <rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">
  <rdf:Description rdf:about=""
    xmlns:crs="http://ns.adobe.com/camera-raw-settings/1.0/"
    ${attrs.join('\n    ')}>
   <crs:Name>
    <rdf:Alt>
     <rdf:li xml:lang="x-default">${escapeXml(presetName)}</rdf:li>
    </rdf:Alt>
   </crs:Name>
${curveBlocks}
  </rdf:Description>
 </rdf:RDF>
</x:xmpmeta>
`;
}
