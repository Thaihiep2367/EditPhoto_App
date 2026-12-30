export type ToolId =
  | 'adjust'
  | 'filters'
  | 'beauty'
  | 'prompt'
  | 'frame'
  | 'crop'
  | 'brush'
  | 'shapes'
  | 'text'
  | 'mask'
  | 'layers'
  | 'ai';

export type BlendMode =
  | 'source-over'
  | 'multiply'
  | 'screen'
  | 'overlay'
  | 'darken'
  | 'lighten'
  | 'soft-light';

export type HslColorKey =
  | 'red'
  | 'orange'
  | 'yellow'
  | 'green'
  | 'aqua'
  | 'blue'
  | 'purple'
  | 'magenta';

export interface HslChannel {
  hue: number;        // -100 .. 100
  saturation: number; // -100 .. 100
  luminance: number;  // -100 .. 100
}

export type HslSettings = Record<HslColorKey, HslChannel>;

export interface CurvePoint {
  x: number; // 0 .. 255
  y: number; // 0 .. 255
}

export type CurveChannel = 'rgb' | 'r' | 'g' | 'b';

export type ToneCurves = Record<CurveChannel, CurvePoint[]>;

export interface BeautySettings {
  skinSmooth: number;   // 0 .. 100 (mịn da bảo vệ biên cạnh)
  skinBrighten: number; // 0 .. 100 (sáng đều màu da)
  skinRosy: number;     // 0 .. 100 (hồng hào tự nhiên)
  eyeWhiten: number;    // 0 .. 100 (sáng mắt & trắng răng)
  blemishSoft: number;  // 0 .. 100 (giảm quầng thâm / rãnh tối trên da)
  lipTint: number;      // 0 .. 100 (son môi tự nhiên khi nhận diện được khuôn mặt)
  lipColor: string;     // màu son hex
}

export type FrameStyle = 'none' | 'white' | 'polaroid' | 'film';
export type WatermarkPosition = 'br' | 'bl' | 'tr' | 'tl' | 'center';

export interface FrameWatermarkSettings {
  frameStyle: FrameStyle;
  frameColor: string;
  polaroidCaption: string;
  dateStampEnabled: boolean;
  dateStampText: string;
  watermarkText: string;
  watermarkPosition: WatermarkPosition;
  watermarkOpacity: number; // 10 .. 100
  watermarkSize: number;    // 14 .. 72
  watermarkColor: string;
}

export interface Adjustments {
  brightness: number;   // -100 .. 100
  contrast: number;     // -100 .. 100
  saturation: number;   // -100 .. 100
  exposure: number;     // -100 .. 100
  highlights: number;   // -100 .. 100
  shadows: number;      // -100 .. 100
  whites: number;       // -100 .. 100
  blacks: number;       // -100 .. 100
  clarity: number;      // -100 .. 100
  dehaze: number;       // -100 .. 100
  temperature: number;  // -100 .. 100
  tint: number;         // -100 .. 100 (âm: xanh lá, dương: hồng tím)
  hue: number;          // -180 .. 180
  blur: number;         // 0 .. 20
  vignette: number;     // 0 .. 100
  fade: number;         // 0 .. 100 (nâng điểm đen kiểu phim matte)
  grain: number;        // 0 .. 100 (hạt phim nhựa)
  sepia: number;        // 0 .. 100
  grayscale: number;    // 0 .. 100
  shadowColor: string;  // màu ám vùng tối (Split Toning)
  shadowStrength: number; // 0 .. 100
  highlightColor: string; // màu ám vùng sáng (Split Toning)
  highlightStrength: number; // 0 .. 100
  hsl: HslSettings;
  curves: ToneCurves;
  beauty: BeautySettings;
  frameWatermark?: FrameWatermarkSettings;
  lutUrl?: string;      // URL hoặc DataURL của 3D LUT PNG strip
  lutSize?: number;     // 17 hoặc 33
  lutIntensity?: number; // 0 .. 100
}

export interface CropRect {
  x: number;      // 0 .. 1
  y: number;      // 0 .. 1
  width: number;  // 0 .. 1
  height: number; // 0 .. 1
}

export interface TransformState {
  rotation: number;     // bội số 90 (0, 90, 180, 270)
  fineRotation: number; // -45 .. 45
  flipX: boolean;
  flipY: boolean;
  crop: CropRect;
}

export interface Point {
  x: number; // chuẩn hóa 0..1 theo ảnh
  y: number; // chuẩn hóa 0..1 theo ảnh
}

export interface BrushStroke {
  id: string;
  points: Point[];
  color: string;
  size: number;     // px ở kích thước chuẩn 1000px
  opacity: number;  // 0..1
  isEraser: boolean;
  softness?: number; // 0..1 (dùng cho cọ mềm / mặt nạ)
}

export interface MaskStroke {
  id: string;
  points: Point[];
  size: number;     // px ở kích thước chuẩn 1000px
  softness: number; // 0..1
  mode: 'hide' | 'reveal'; // hide = tô đen (ẩn), reveal = tô trắng (hiện lại)
}

export interface LayerMask {
  enabled: boolean;
  inverted: boolean; // false = hiện toàn bộ rồi ẩn chỗ tô; true = ẩn toàn bộ rồi hiện chỗ tô
  strokes: MaskStroke[];
}

export interface TextLayerData {
  text: string;
  x: number; // 0..1
  y: number; // 0..1
  fontSize: number; // px tương đối ở chiều rộng 1000px
  color: string;
  backgroundColor: string;
  fontFamily: string;
  bold: boolean;
  italic: boolean;
  align: 'left' | 'center' | 'right';
}

export type ShapeKind = 'rect' | 'circle' | 'arrow' | 'line' | 'star';

export interface ShapeLayerData {
  kind: ShapeKind;
  x: number;      // tâm X (0..1)
  y: number;      // tâm Y (0..1)
  width: number;  // 0.05..1
  height: number; // 0.05..1
  fillColor: string; // 'transparent' nếu không tô nền
  strokeColor: string;
  strokeWidth: number; // px ở chuẩn 1000px
  cornerRadius: number; // px cho hình chữ nhật
  rotation: number; // -180..180
}

export interface OverlayImageData {
  src: string;
  x: number;      // tâm X (0..1)
  y: number;      // tâm Y (0..1)
  scale: number;  // 0.05..2 (tỷ lệ theo chiều rộng ảnh chính)
  rotation: number; // -180..180
  aspectRatio: number; // width / height của ảnh chồng
}

export type LayerType = 'image' | 'overlay' | 'drawing' | 'shape' | 'text';

export interface Layer {
  id: string;
  name: string;
  type: LayerType;
  visible: boolean;
  opacity: number; // 0..100
  blendMode: BlendMode;
  locked: boolean;
  strokes?: BrushStroke[];
  textData?: TextLayerData;
  shapeData?: ShapeLayerData;
  overlayData?: OverlayImageData;
  mask?: LayerMask;
  customSrc?: string; // ảnh đã qua xử lý AI (tách nền, xóa vật thể, làm nét)
}

export interface BrushSettings {
  color: string;
  size: number;
  opacity: number; // 10..100
  isEraser: boolean;
}

export interface MaskBrushSettings {
  mode: 'hide' | 'reveal';
  size: number;
  softness: number; // 0..100
}

export type PresetCategory =
  | 'vietnam'
  | 'film'
  | 'cinema'
  | 'lifestyle'
  | 'moody'
  | 'bw'
  | 'custom';

export interface FilterPreset {
  id: string;
  name: string;
  category: PresetCategory;
  description: string;
  accent: string;
  adjustments: Partial<Adjustments>;
}

export interface HistorySnapshot {
  adjustments: Adjustments;
  transform: TransformState;
  layers: Layer[];
  activePresetId: string;
  label?: string;
  timestamp?: number;
}

export type ExportFormat = 'image/png' | 'image/jpeg' | 'image/webp';
