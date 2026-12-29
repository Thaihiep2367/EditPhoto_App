import { InpaintStroke } from './aiTools';
import { getCachedFaceMask } from './faceLandmarker';
import { preloadLutImage } from './lut3d';
import { renderImageWithWebGL } from './webglColorEngine';
import {
  Adjustments,
  BrushStroke,
  ExportFormat,
  Layer,
  LayerMask,
  ShapeLayerData,
  TransformState,
} from '../types/editor';

export interface RenderState {
  adjustments: Adjustments;
  transform: TransformState;
  layers: Layer[];
}

// Cache ảnh chồng (overlay) để không load lại mỗi frame
const overlayCache = new Map<string, HTMLImageElement>();

// Canvas Pool tái sử dụng offscreen canvas để tránh tạo rác bộ nhớ GC khi kéo slider liên tục
const canvasPool: Record<string, HTMLCanvasElement> = {};

function getPooledCanvas(key: string, width: number, height: number): HTMLCanvasElement {
  let c = canvasPool[key];
  if (!c) {
    c = document.createElement('canvas');
    canvasPool[key] = c;
  }
  if (c.width !== width || c.height !== height) {
    c.width = width;
    c.height = height;
  } else {
    const ctx = c.getContext('2d');
    ctx?.clearRect(0, 0, width, height);
  }
  return c;
}

export function preloadOverlayImage(src: string): Promise<HTMLImageElement> {
  const cached = overlayCache.get(src);
  if (cached && cached.complete && cached.naturalWidth > 0) {
    return Promise.resolve(cached);
  }
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      overlayCache.set(src, img);
      resolve(img);
    };
    img.onerror = reject;
    img.src = src;
  });
}

// Cache mẫu hạt phim (Film Grain) để render nhanh
let cachedGrainPattern: HTMLCanvasElement | null = null;

function getGrainTile(): HTMLCanvasElement {
  if (cachedGrainPattern) return cachedGrainPattern;
  const tile = document.createElement('canvas');
  tile.width = 160;
  tile.height = 160;
  const ctx = tile.getContext('2d');
  if (ctx) {
    const imgData = ctx.createImageData(160, 160);
    const d = imgData.data;
    for (let i = 0; i < d.length; i += 4) {
      const v = Math.floor(Math.random() * 255);
      d[i] = v;
      d[i + 1] = v;
      d[i + 2] = v;
      d[i + 3] = 255;
    }
    ctx.putImageData(imgData, 0, 0);
  }
  cachedGrainPattern = tile;
  return tile;
}

function buildCssFilter(adj: Adjustments): string {
  const brightness = Math.max(0.1, 1 + adj.brightness / 100 + adj.exposure / 160);
  const contrast = Math.max(0.1, 1 + adj.contrast / 100);
  const saturate = Math.max(0, 1 + adj.saturation / 100);
  const parts = [
    `brightness(${brightness.toFixed(3)})`,
    `contrast(${contrast.toFixed(3)})`,
    `saturate(${saturate.toFixed(3)})`,
  ];
  if (adj.hue !== 0) parts.push(`hue-rotate(${adj.hue}deg)`);
  if (adj.sepia > 0) parts.push(`sepia(${(adj.sepia / 100).toFixed(3)})`);
  if (adj.grayscale > 0) parts.push(`grayscale(${(adj.grayscale / 100).toFixed(3)})`);
  if (adj.blur > 0) parts.push(`blur(${adj.blur.toFixed(1)}px)`);
  return parts.join(' ');
}

function traceSmoothPath(
  ctx: CanvasRenderingContext2D,
  points: { x: number; y: number }[],
  width: number,
  height: number
) {
  ctx.beginPath();
  const first = points[0];
  ctx.moveTo(first.x * width, first.y * height);

  if (points.length === 1) {
    ctx.lineTo(first.x * width + 0.1, first.y * height + 0.1);
  } else {
    for (let i = 1; i < points.length; i++) {
      const prev = points[i - 1];
      const curr = points[i];
      const midX = ((prev.x + curr.x) / 2) * width;
      const midY = ((prev.y + curr.y) / 2) * height;
      ctx.quadraticCurveTo(prev.x * width, prev.y * height, midX, midY);
    }
    const last = points[points.length - 1];
    ctx.lineTo(last.x * width, last.y * height);
  }
}

function drawStrokesToContext(
  ctx: CanvasRenderingContext2D,
  strokes: BrushStroke[],
  width: number,
  height: number
) {
  const scaleFactor = Math.max(width, height) / 1000;

  for (const stroke of strokes) {
    if (stroke.points.length === 0) continue;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = Math.max(1, stroke.size * scaleFactor);
    if (stroke.isEraser) {
      ctx.globalCompositeOperation = 'destination-out';
      ctx.strokeStyle = 'rgba(0,0,0,1)';
      ctx.globalAlpha = 1;
    } else {
      ctx.globalCompositeOperation = 'source-over';
      ctx.strokeStyle = stroke.color;
      ctx.globalAlpha = stroke.opacity;
    }

    traceSmoothPath(ctx, stroke.points, width, height);
    ctx.stroke();
    ctx.restore();
  }
}

function drawShapeToContext(
  ctx: CanvasRenderingContext2D,
  data: ShapeLayerData,
  width: number,
  height: number
) {
  const cx = data.x * width;
  const cy = data.y * height;
  const w = data.width * width;
  const h = data.height * height;
  const scaleFactor = Math.max(width, height) / 1000;
  const strokeW = Math.max(0, data.strokeWidth * scaleFactor);

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate((data.rotation * Math.PI) / 180);

  ctx.fillStyle = data.fillColor;
  ctx.strokeStyle = data.strokeColor;
  ctx.lineWidth = strokeW;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const hasFill = data.fillColor && data.fillColor !== 'transparent';
  const hasStroke = strokeW > 0 && data.strokeColor && data.strokeColor !== 'transparent';

  if (data.kind === 'rect') {
    const r = Math.min(data.cornerRadius * scaleFactor, Math.min(w, h) / 2);
    ctx.beginPath();
    ctx.roundRect(-w / 2, -h / 2, w, h, Math.max(0, r));
    if (hasFill) ctx.fill();
    if (hasStroke) ctx.stroke();
  } else if (data.kind === 'circle') {
    ctx.beginPath();
    ctx.ellipse(0, 0, Math.max(1, w / 2), Math.max(1, h / 2), 0, 0, Math.PI * 2);
    if (hasFill) ctx.fill();
    if (hasStroke) ctx.stroke();
  } else if (data.kind === 'line') {
    ctx.beginPath();
    ctx.moveTo(-w / 2, 0);
    ctx.lineTo(w / 2, 0);
    if (hasStroke) ctx.stroke();
  } else if (data.kind === 'arrow') {
    const headLen = Math.max(14 * scaleFactor, strokeW * 2.6);
    ctx.beginPath();
    ctx.moveTo(-w / 2, 0);
    ctx.lineTo(w / 2, 0);
    ctx.moveTo(w / 2 - headLen, -headLen * 0.65);
    ctx.lineTo(w / 2, 0);
    ctx.lineTo(w / 2 - headLen, headLen * 0.65);
    if (hasStroke) ctx.stroke();
  } else if (data.kind === 'star') {
    const spikes = 5;
    const outerR = Math.min(w, h) / 2;
    const innerR = outerR * 0.44;
    ctx.beginPath();
    for (let i = 0; i < spikes * 2; i++) {
      const r = i % 2 === 0 ? outerR : innerR;
      const angle = (i * Math.PI) / spikes - Math.PI / 2;
      const px = Math.cos(angle) * r;
      const py = Math.sin(angle) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    if (hasFill) ctx.fill();
    if (hasStroke) ctx.stroke();
  }

  ctx.restore();
}

function drawTextLayer(
  ctx: CanvasRenderingContext2D,
  layer: Layer,
  width: number,
  height: number
) {
  const data = layer.textData;
  if (!data || !data.text.trim()) return;

  const scaleFactor = width / 1000;
  const fontSize = Math.max(12, data.fontSize * scaleFactor);
  const weight = data.bold ? '700' : '400';
  const style = data.italic ? 'italic' : 'normal';

  ctx.save();
  ctx.font = `${style} ${weight} ${fontSize}px ${data.fontFamily}`;
  ctx.textAlign = data.align;
  ctx.textBaseline = 'middle';

  const lines = data.text.split('\n');
  const lineHeight = fontSize * 1.25;
  const cx = data.x * width;
  const cy = data.y * height;

  if (data.backgroundColor && data.backgroundColor !== 'transparent') {
    const maxLineWidth = Math.max(
      ...lines.map((line) => ctx.measureText(line).width)
    );
    const padX = fontSize * 0.4;
    const padY = fontSize * 0.25;
    const boxW = maxLineWidth + padX * 2;
    const boxH = lines.length * lineHeight + padY * 2;
    let boxX = cx - boxW / 2;
    if (data.align === 'left') boxX = cx - padX;
    if (data.align === 'right') boxX = cx - boxW + padX;
    const boxY = cy - boxH / 2;

    ctx.fillStyle = data.backgroundColor;
    ctx.beginPath();
    ctx.roundRect(boxX, boxY, boxW, boxH, Math.max(6, fontSize * 0.18));
    ctx.fill();
  }

  ctx.fillStyle = data.color;
  ctx.shadowColor = 'rgba(0, 0, 0, 0.35)';
  ctx.shadowBlur = Math.max(2, fontSize * 0.08);
  ctx.shadowOffsetY = Math.max(1, fontSize * 0.04);

  const startY = cy - ((lines.length - 1) * lineHeight) / 2;
  lines.forEach((line, idx) => {
    ctx.fillText(line, cx, startY + idx * lineHeight);
  });
  ctx.restore();
}

function applyMaskToCanvas(
  layerCanvas: HTMLCanvasElement,
  mask: LayerMask
) {
  const w = layerCanvas.width;
  const h = layerCanvas.height;
  const maskCanvas = getPooledCanvas('mask', w, h);
  const mctx = maskCanvas.getContext('2d');
  if (!mctx) return;

  // Nếu không đảo ngược: mặc định hiện toàn bộ (trắng), tô để ẩn
  // Nếu đảo ngược: mặc định ẩn toàn bộ (trong suốt), tô để hiện
  if (!mask.inverted) {
    mctx.fillStyle = '#ffffff';
    mctx.fillRect(0, 0, w, h);
  }

  const scaleFactor = Math.max(w, h) / 1000;

  for (const stroke of mask.strokes) {
    if (stroke.points.length === 0) continue;
    mctx.save();
    mctx.lineCap = 'round';
    mctx.lineJoin = 'round';
    const lineW = Math.max(2, stroke.size * scaleFactor);
    mctx.lineWidth = lineW;

    const blurPx = (stroke.softness / 100) * (lineW * 0.45);
    if (blurPx > 0.5) {
      mctx.filter = `blur(${blurPx.toFixed(1)}px)`;
    }

    if (stroke.mode === 'hide') {
      mctx.globalCompositeOperation = 'destination-out';
      mctx.strokeStyle = 'rgba(0,0,0,1)';
    } else {
      mctx.globalCompositeOperation = 'source-over';
      mctx.strokeStyle = '#ffffff';
    }

    traceSmoothPath(mctx, stroke.points, w, h);
    mctx.stroke();
    mctx.restore();
  }

  const lctx = layerCanvas.getContext('2d');
  if (!lctx) return;
  lctx.save();
  lctx.globalCompositeOperation = 'destination-in';
  lctx.drawImage(maskCanvas, 0, 0);
  lctx.restore();
}

export function getOutputDimensions(
  image: HTMLImageElement,
  transform: TransformState,
  ignoreCrop = false
): { width: number; height: number } {
  const isRotated90 = Math.abs(transform.rotation % 180) === 90;
  const baseW = isRotated90 ? image.naturalHeight : image.naturalWidth;
  const baseH = isRotated90 ? image.naturalWidth : image.naturalHeight;

  if (ignoreCrop) {
    return {
      width: Math.max(1, Math.round(baseW)),
      height: Math.max(1, Math.round(baseH)),
    };
  }

  return {
    width: Math.max(1, Math.round(baseW * transform.crop.width)),
    height: Math.max(1, Math.round(baseH * transform.crop.height)),
  };
}

export function renderComposition(
  canvas: HTMLCanvasElement,
  image: HTMLImageElement,
  state: RenderState,
  options?: {
    showOriginal?: boolean;
    ignoreCrop?: boolean;
    maxDimension?: number;
    onOverlayLoaded?: () => void;
    inpaintStrokes?: InpaintStroke[];
  }
) {
  const showOriginal = options?.showOriginal ?? false;
  const ignoreCrop = options?.ignoreCrop ?? false;
  const { adjustments, transform, layers } = state;

  const baseLayer = layers.find((l) => l.type === 'image');
  const cachedAiBase =
    !showOriginal && baseLayer?.customSrc ? overlayCache.get(baseLayer.customSrc) : undefined;
  const effectiveBase =
    cachedAiBase && cachedAiBase.complete && cachedAiBase.naturalWidth > 0
      ? cachedAiBase
      : image;

  // 1. Kích thước hệ tọa độ gốc (sceneCanvas — chưa xoay/lật)
  const rawW = effectiveBase.naturalWidth;
  const rawH = effectiveBase.naturalHeight;

  let scale = 1;
  if (options?.maxDimension) {
    const longest = Math.max(rawW, rawH);
    if (longest > options.maxDimension) {
      scale = options.maxDimension / longest;
    }
  }

  const sceneW = Math.max(1, Math.round(rawW * scale));
  const sceneH = Math.max(1, Math.round(rawH * scale));

  const sceneCanvas = getPooledCanvas('scene', sceneW, sceneH);
  const scCtx = sceneCanvas.getContext('2d');
  if (!scCtx) return;

  if (showOriginal) {
    scCtx.drawImage(image, 0, 0, sceneW, sceneH);
  } else {
    for (const layer of layers) {
      if (!layer.visible || layer.opacity <= 0) continue;

      const hasActiveMask = Boolean(
        layer.mask?.enabled && (layer.mask.inverted || layer.mask.strokes.length > 0)
      );

      const layerCanvas = getPooledCanvas('layer', sceneW, sceneH);
      const lctx = layerCanvas.getContext('2d');
      if (!lctx) continue;

      if (layer.type === 'image') {
        let baseImg = image;
        if (layer.customSrc) {
          const cached = overlayCache.get(layer.customSrc);
          if (cached && cached.complete && cached.naturalWidth > 0) {
            baseImg = cached;
          } else {
            preloadOverlayImage(layer.customSrc).then(() => options?.onOverlayLoaded?.());
          }
        }

        // Ưu tiên WebGL GPU (nhanh, hỗ trợ đầy đủ HSL 8 màu, Tone Curve, 3D LUT, Face Mask MediaPipe)
        const faceMask = getCachedFaceMask(layer.customSrc ?? image.src)?.canvas ?? null;
        const glCanvas = renderImageWithWebGL(
          baseImg,
          sceneW,
          sceneH,
          adjustments,
          options?.onOverlayLoaded,
          faceMask
        );
        if (glCanvas) {
          lctx.save();
          if (adjustments.blur > 0) {
            lctx.filter = `blur(${adjustments.blur.toFixed(1)}px)`;
          }
          lctx.drawImage(glCanvas, 0, 0, sceneW, sceneH);
          lctx.restore();
        } else {
          // Fallback Canvas 2D nếu trình duyệt không bật WebGL
          lctx.save();
          lctx.filter = buildCssFilter(adjustments);
          lctx.drawImage(baseImg, 0, 0, sceneW, sceneH);
          lctx.restore();

          if (adjustments.temperature !== 0) {
            lctx.save();
            lctx.globalCompositeOperation = 'soft-light';
            const intensity = Math.min(0.45, Math.abs(adjustments.temperature) / 180);
            lctx.fillStyle =
              adjustments.temperature > 0
                ? `rgba(255, 165, 64, ${intensity})`
                : `rgba(56, 152, 255, ${intensity})`;
            lctx.fillRect(0, 0, sceneW, sceneH);
            lctx.restore();
          }

          if (adjustments.tint !== 0) {
            lctx.save();
            lctx.globalCompositeOperation = 'soft-light';
            const intensity = Math.min(0.38, Math.abs(adjustments.tint) / 210);
            lctx.fillStyle =
              adjustments.tint > 0
                ? `rgba(236, 72, 153, ${intensity})`
                : `rgba(34, 197, 94, ${intensity})`;
            lctx.fillRect(0, 0, sceneW, sceneH);
            lctx.restore();
          }

          if (adjustments.shadowStrength > 0 && adjustments.shadowColor) {
            lctx.save();
            lctx.globalCompositeOperation = 'lighten';
            lctx.globalAlpha = Math.min(0.32, (adjustments.shadowStrength / 100) * 0.32);
            lctx.fillStyle = adjustments.shadowColor;
            lctx.fillRect(0, 0, sceneW, sceneH);
            lctx.restore();
          }

          if (adjustments.highlightStrength > 0 && adjustments.highlightColor) {
            lctx.save();
            lctx.globalCompositeOperation = 'soft-light';
            lctx.globalAlpha = Math.min(0.42, (adjustments.highlightStrength / 100) * 0.42);
            lctx.fillStyle = adjustments.highlightColor;
            lctx.fillRect(0, 0, sceneW, sceneH);
            lctx.restore();
          }

          if (adjustments.fade > 0) {
            lctx.save();
            lctx.globalCompositeOperation = 'lighten';
            const grayVal = Math.round(18 + (adjustments.fade / 100) * 42);
            lctx.fillStyle = `rgb(${grayVal}, ${grayVal}, ${grayVal + 3})`;
            lctx.fillRect(0, 0, sceneW, sceneH);
            lctx.restore();
          }

          if (adjustments.grain > 0) {
            lctx.save();
            lctx.globalCompositeOperation = 'overlay';
            lctx.globalAlpha = Math.min(0.32, (adjustments.grain / 100) * 0.32);
            const pattern = lctx.createPattern(getGrainTile(), 'repeat');
            if (pattern) {
              lctx.fillStyle = pattern;
              lctx.fillRect(0, 0, sceneW, sceneH);
            }
            lctx.restore();
          }

          if (adjustments.vignette > 0) {
            lctx.save();
            const radius = Math.hypot(sceneW, sceneH) * 0.55;
            const grad = lctx.createRadialGradient(
              sceneW / 2,
              sceneH / 2,
              radius * 0.32,
              sceneW / 2,
              sceneH / 2,
              radius
            );
            grad.addColorStop(0, 'rgba(0,0,0,0)');
            grad.addColorStop(1, `rgba(0,0,0,${(adjustments.vignette / 100) * 0.82})`);
            lctx.fillStyle = grad;
            lctx.fillRect(0, 0, sceneW, sceneH);
            lctx.restore();
          }
        }
      } else if (layer.type === 'overlay' && layer.overlayData) {
        const od = layer.overlayData;
        const ovImg = overlayCache.get(od.src);
        if (ovImg && ovImg.complete && ovImg.naturalWidth > 0) {
          const drawW = od.scale * sceneW;
          const drawH = drawW / (od.aspectRatio || 1);
          lctx.save();
          lctx.translate(od.x * sceneW, od.y * sceneH);
          lctx.rotate((od.rotation * Math.PI) / 180);
          lctx.drawImage(ovImg, -drawW / 2, -drawH / 2, drawW, drawH);
          lctx.restore();
        } else {
          preloadOverlayImage(od.src).then(() => options?.onOverlayLoaded?.());
        }
      } else if (layer.type === 'drawing' && layer.strokes && layer.strokes.length > 0) {
        drawStrokesToContext(lctx, layer.strokes, sceneW, sceneH);
      } else if (layer.type === 'shape' && layer.shapeData) {
        drawShapeToContext(lctx, layer.shapeData, sceneW, sceneH);
      } else if (layer.type === 'text') {
        drawTextLayer(lctx, layer, sceneW, sceneH);
      }

      if (hasActiveMask && layer.mask) {
        applyMaskToCanvas(layerCanvas, layer.mask);
      }

      scCtx.save();
      scCtx.globalAlpha = layer.opacity / 100;
      scCtx.globalCompositeOperation = layer.blendMode;
      scCtx.drawImage(layerCanvas, 0, 0);
      scCtx.restore();
    }
  }

  // Vẽ lớp phủ vùng tô đỏ cho công cụ Xóa chi tiết (cũng xoay/lật đồng bộ với ảnh)
  if (!showOriginal && options?.inpaintStrokes && options.inpaintStrokes.length > 0) {
    const sf = Math.max(sceneW, sceneH) / 1000;
    scCtx.save();
    scCtx.lineCap = 'round';
    scCtx.lineJoin = 'round';
    scCtx.strokeStyle = 'rgba(244, 63, 94, 0.55)';
    for (const st of options.inpaintStrokes) {
      if (st.points.length === 0) continue;
      scCtx.lineWidth = Math.max(3, st.size * sf);
      traceSmoothPath(scCtx, st.points, sceneW, sceneH);
      scCtx.stroke();
    }
    scCtx.restore();
  }

  // 2. Xoay & Lật toàn bộ sceneCanvas đồng bộ (ảnh + nét vẽ + chữ + hình + mặt nạ)
  const isRotated90 = Math.abs(transform.rotation % 180) === 90;
  const stageW = isRotated90 ? sceneH : sceneW;
  const stageH = isRotated90 ? sceneW : sceneH;

  const stageCanvas = getPooledCanvas('stage', stageW, stageH);
  const sctx = stageCanvas.getContext('2d');
  if (!sctx) return;

  sctx.save();
  sctx.translate(stageW / 2, stageH / 2);
  const totalRad =
    ((transform.rotation + (showOriginal ? 0 : transform.fineRotation)) * Math.PI) / 180;
  sctx.rotate(totalRad);

  if (!showOriginal && transform.fineRotation !== 0) {
    const absRad = Math.abs((transform.fineRotation * Math.PI) / 180);
    const zoomFix =
      Math.cos(absRad) + Math.sin(absRad) * Math.max(stageW / stageH, stageH / stageW);
    sctx.scale(zoomFix, zoomFix);
  }

  sctx.scale(transform.flipX ? -1 : 1, transform.flipY ? -1 : 1);
  sctx.drawImage(sceneCanvas, -sceneW / 2, -sceneH / 2, sceneW, sceneH);
  sctx.restore();

  // 3. Cắt (Crop) & Áp Khung viền / Date Stamp / Watermark ra canvas đích
  const crop = ignoreCrop ? { x: 0, y: 0, width: 1, height: 1 } : transform.crop;
  const sx = Math.round(crop.x * stageW);
  const sy = Math.round(crop.y * stageH);
  const sw = Math.max(1, Math.round(crop.width * stageW));
  const sh = Math.max(1, Math.round(crop.height * stageH));

  const fw = !showOriginal && !ignoreCrop ? adjustments.frameWatermark : undefined;
  const style = fw?.frameStyle ?? 'none';

  let padL = 0, padR = 0, padT = 0, padB = 0;
  const minEdge = Math.min(sw, sh);
  if (style === 'white') {
    const p = Math.round(minEdge * 0.05);
    padL = padR = padT = padB = p;
  } else if (style === 'polaroid') {
    const p = Math.round(minEdge * 0.055);
    padL = padR = padT = p;
    padB = Math.round(minEdge * 0.2);
  } else if (style === 'film') {
    padL = padR = Math.round(minEdge * 0.085);
    padT = padB = Math.round(minEdge * 0.035);
  }

  const outW = sw + padL + padR;
  const outH = sh + padT + padB;

  if (canvas.width !== outW || canvas.height !== outH) {
    canvas.width = outW;
    canvas.height = outH;
  }

  const outCtx = canvas.getContext('2d');
  if (!outCtx) return;
  outCtx.clearRect(0, 0, outW, outH);

  // Vẽ nền khung viền nếu có
  if (style === 'white' || style === 'polaroid') {
    outCtx.fillStyle = fw?.frameColor || '#ffffff';
    outCtx.fillRect(0, 0, outW, outH);
  } else if (style === 'film') {
    outCtx.fillStyle = '#111114';
    outCtx.fillRect(0, 0, outW, outH);
    // Vẽ lỗ đục cuộn phim 35mm hai bên
    const holeW = Math.max(6, Math.round(padL * 0.44));
    const holeH = Math.max(8, Math.round(holeW * 1.45));
    const gap = Math.round(holeH * 1.55);
    const holeXLeft = Math.round((padL - holeW) / 2);
    const holeXRight = outW - padR + Math.round((padR - holeW) / 2);
    outCtx.fillStyle = '#e5e7eb';
    for (let hy = Math.round(gap * 0.4); hy < outH - holeH; hy += gap) {
      outCtx.beginPath();
      outCtx.roundRect(holeXLeft, hy, holeW, holeH, Math.max(2, holeW * 0.2));
      outCtx.roundRect(holeXRight, hy, holeW, holeH, Math.max(2, holeW * 0.2));
      outCtx.fill();
    }
  }

  // Vẽ ảnh chính vào trong khung
  outCtx.drawImage(stageCanvas, sx, sy, sw, sh, padL, padT, sw, sh);

  // Chú thích Polaroid
  if (style === 'polaroid' && fw?.polaroidCaption?.trim()) {
    const capSize = Math.max(14, Math.round(padB * 0.34));
    outCtx.save();
    outCtx.font = `italic 500 ${capSize}px Georgia, Cambria, serif`;
    outCtx.fillStyle = '#334155';
    outCtx.textAlign = 'center';
    outCtx.textBaseline = 'middle';
    outCtx.fillText(fw.polaroidCaption.trim(), outW / 2, padT + sh + padB / 2);
    outCtx.restore();
  }

  // Dấu ngày tháng máy ảnh film (Date Stamp 90s)
  if (fw?.dateStampEnabled && fw.dateStampText.trim()) {
    const dsSize = Math.max(14, Math.round(minEdge * 0.042));
    outCtx.save();
    outCtx.font = `700 ${dsSize}px Consolas, "Courier New", monospace`;
    outCtx.fillStyle = '#ff6b1a';
    outCtx.shadowColor = 'rgba(255, 60, 0, 0.85)';
    outCtx.shadowBlur = Math.max(4, dsSize * 0.35);
    outCtx.textAlign = 'right';
    outCtx.textBaseline = 'bottom';
    outCtx.fillText(
      fw.dateStampText.trim(),
      padL + sw - Math.round(minEdge * 0.04),
      padT + sh - Math.round(minEdge * 0.035)
    );
    outCtx.restore();
  }

  // Đóng dấu Watermark / Chữ ký
  if (fw?.watermarkText?.trim()) {
    const wmSize = Math.max(12, Math.round((fw.watermarkSize / 1000) * Math.max(sw, sh)));
    const margin = Math.round(minEdge * 0.035);
    outCtx.save();
    outCtx.globalAlpha = Math.max(0.08, Math.min(1, fw.watermarkOpacity / 100));
    outCtx.font = `600 ${wmSize}px Inter, system-ui, sans-serif`;
    outCtx.fillStyle = fw.watermarkColor || '#ffffff';
    outCtx.shadowColor = 'rgba(0,0,0,0.45)';
    outCtx.shadowBlur = Math.max(2, wmSize * 0.15);

    const text = fw.watermarkText.trim();
    if (fw.watermarkPosition === 'center') {
      outCtx.translate(padL + sw / 2, padT + sh / 2);
      outCtx.rotate((-24 * Math.PI) / 180);
      outCtx.textAlign = 'center';
      outCtx.textBaseline = 'middle';
      outCtx.fillText(text, 0, 0);
    } else {
      const isLeft = fw.watermarkPosition === 'tl' || fw.watermarkPosition === 'bl';
      const isTop = fw.watermarkPosition === 'tl' || fw.watermarkPosition === 'tr';
      outCtx.textAlign = isLeft ? 'left' : 'right';
      outCtx.textBaseline = isTop ? 'top' : 'bottom';
      const wx = isLeft ? padL + margin : padL + sw - margin;
      const wy = isTop ? padT + margin : padT + sh - margin;
      outCtx.fillText(text, wx, wy);
    }
    outCtx.restore();
  }
}

export async function exportComposition(
  image: HTMLImageElement,
  state: RenderState,
  format: ExportFormat,
  quality = 0.92
): Promise<Blob | null> {
  // Đảm bảo tất cả ảnh overlay & ảnh đã qua AI tải xong trước khi xuất
  const extraUrls = state.layers
    .filter((l) => l.visible)
    .flatMap((l) => {
      const urls: string[] = [];
      if (l.type === 'overlay' && l.overlayData?.src) urls.push(l.overlayData.src);
      if (l.type === 'image' && l.customSrc) urls.push(l.customSrc);
      return urls;
    });
  await Promise.all(extraUrls.map((u) => preloadOverlayImage(u).catch(() => null)));
  if (state.adjustments.lutUrl) {
    await preloadLutImage(state.adjustments.lutUrl).catch(() => null);
  }

  const outCanvas = document.createElement('canvas');
  renderComposition(outCanvas, image, state, {
    showOriginal: false,
    ignoreCrop: false,
  });

  return new Promise((resolve) => {
    outCanvas.toBlob(
      (blob) => resolve(blob),
      format,
      format === 'image/png' ? undefined : quality
    );
  });
}
