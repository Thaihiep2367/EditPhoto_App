import { Adjustments, HslColorKey } from '../types/editor';
import { buildCombinedCurveLutTextureData } from './curveLut';
import { getCachedLutImage, preloadLutImage } from './lut3d';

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

const VERTEX_SHADER = `
attribute vec2 a_position;
attribute vec2 a_texCoord;
varying vec2 v_texCoord;
void main() {
  gl_Position = vec4(a_position, 0.0, 1.0);
  v_texCoord = a_texCoord;
}
`;

const FRAGMENT_SHADER = `
precision mediump float;

uniform sampler2D u_image;
uniform sampler2D u_curveLut;
uniform sampler2D u_lut3d;
uniform sampler2D u_faceMask;
uniform float u_hasFaceMask;
uniform float u_hasLut;
uniform float u_lutSize;
uniform float u_lutIntensity;
uniform vec2 u_texelSize;

uniform float u_exposure;
uniform float u_brightness;
uniform float u_contrast;
uniform float u_highlights;
uniform float u_shadows;
uniform float u_whites;
uniform float u_blacks;
uniform float u_clarity;
uniform float u_dehaze;
uniform float u_temperature;
uniform float u_tint;
uniform float u_saturation;
uniform float u_hue;
uniform float u_sepia;
uniform float u_grayscale;
uniform float u_fade;
uniform float u_vignette;
uniform float u_grain;

uniform vec3 u_shadowColor;
uniform float u_shadowStrength;
uniform vec3 u_highlightColor;
uniform float u_highlightStrength;

uniform float u_hslHue[8];
uniform float u_hslSat[8];
uniform float u_hslLum[8];

uniform float u_skinSmooth;
uniform float u_skinBrighten;
uniform float u_skinRosy;
uniform float u_eyeWhiten;
uniform float u_blemishSoft;
uniform float u_lipTint;
uniform vec3 u_lipColor;

varying vec2 v_texCoord;

vec3 rgb2hsl(vec3 c) {
  float maxC = max(c.r, max(c.g, c.b));
  float minC = min(c.r, min(c.g, c.b));
  float l = (maxC + minC) * 0.5;
  float s = 0.0;
  float h = 0.0;
  if (maxC != minC) {
    float d = maxC - minC;
    s = l > 0.5 ? d / (2.0 - maxC - minC) : d / (maxC + minC);
    if (maxC == c.r) {
      h = (c.g - c.b) / d + (c.g < c.b ? 6.0 : 0.0);
    } else if (maxC == c.g) {
      h = (c.b - c.r) / d + 2.0;
    } else {
      h = (c.r - c.g) / d + 4.0;
    }
    h /= 6.0;
  }
  return vec3(h, s, l);
}

float hue2rgb(float p, float q, float t) {
  if (t < 0.0) t += 1.0;
  if (t > 1.0) t -= 1.0;
  if (t < 1.0 / 6.0) return p + (q - p) * 6.0 * t;
  if (t < 0.5) return q;
  if (t < 2.0 / 3.0) return p + (q - p) * (2.0 / 3.0 - t) * 6.0;
  return p;
}

vec3 hsl2rgb(vec3 hsl) {
  float h = fract(hsl.x);
  float s = clamp(hsl.y, 0.0, 1.0);
  float l = clamp(hsl.z, 0.0, 1.0);
  if (s == 0.0) return vec3(l);
  float q = l < 0.5 ? l * (1.0 + s) : l + s - l * s;
  float p = 2.0 * l - q;
  return vec3(
    hue2rgb(p, q, h + 1.0 / 3.0),
    hue2rgb(p, q, h),
    hue2rgb(p, q, h - 1.0 / 3.0)
  );
}

float hueDistance(float h1, float h2) {
  float d = abs(h1 - h2);
  return min(d, 1.0 - d);
}

float randHash(vec2 co) {
  return fract(sin(dot(co.xy, vec2(12.9898, 78.233))) * 43758.5453);
}

vec3 sampleLut3D(vec3 color, float size) {
  float maxIdx = size - 1.0;
  float blue = clamp(color.b, 0.0, 1.0) * maxIdx;
  float b0 = floor(blue);
  float b1 = min(maxIdx, b0 + 1.0);
  float bFrac = blue - b0;

  float u0 = (b0 * size + 0.5 + clamp(color.r, 0.0, 1.0) * maxIdx) / (size * size);
  float u1 = (b1 * size + 0.5 + clamp(color.r, 0.0, 1.0) * maxIdx) / (size * size);
  float v = (0.5 + clamp(color.g, 0.0, 1.0) * maxIdx) / size;

  vec3 c0 = texture2D(u_lut3d, vec2(u0, v)).rgb;
  vec3 c1 = texture2D(u_lut3d, vec2(u1, v)).rgb;
  return mix(c0, c1, bFrac);
}

// Nhận diện vùng da người mượt bằng không gian màu YCbCr
float computeSkinMask(vec3 rgb) {
  float cb = 128.0 - 37.797 * rgb.r - 74.203 * rgb.g + 112.0 * rgb.b;
  float cr = 128.0 + 112.0 * rgb.r - 93.786 * rgb.g - 18.214 * rgb.b;
  float cbMask = smoothstep(70.0, 86.0, cb) * (1.0 - smoothstep(122.0, 136.0, cb));
  float crMask = smoothstep(128.0, 138.0, cr) * (1.0 - smoothstep(168.0, 182.0, cr));
  float rgCheck = smoothstep(-0.02, 0.06, rgb.r - rgb.g);
  return clamp(cbMask * crMask * rgCheck, 0.0, 1.0);
}

vec3 bilateralSkinSmooth(vec2 uv, vec3 center, vec2 texel, float strength) {
  vec2 offsets[8];
  offsets[0] = vec2( 2.0,  0.0);
  offsets[1] = vec2(-2.0,  0.0);
  offsets[2] = vec2( 0.0,  2.0);
  offsets[3] = vec2( 0.0, -2.0);
  offsets[4] = vec2( 3.5,  3.5);
  offsets[5] = vec2(-3.5,  3.5);
  offsets[6] = vec2( 3.5, -3.5);
  offsets[7] = vec2(-3.5, -3.5);

  float sigma = 0.012 + strength * 0.018;
  vec3 sum = center;
  float wSum = 1.0;

  for (int i = 0; i < 8; i++) {
    vec3 s = texture2D(u_image, uv + offsets[i] * texel).rgb;
    vec3 diff = s - center;
    float colorDist = dot(diff, diff);
    float w = exp(-colorDist / sigma);
    sum += s * w;
    wSum += w;
  }

  return sum / wSum;
}

void main() {
  vec4 tex = texture2D(u_image, v_texCoord);
  vec3 c = tex.rgb;

  // 0. Làm đẹp chân dung (ưu tiên Face Mask 3 kênh từ MediaPipe, tự fallback về YCbCr nếu không có khuôn mặt)
  float hasBeauty = u_skinSmooth + u_skinBrighten + u_skinRosy + u_eyeWhiten + u_blemishSoft + u_lipTint;
  if (hasBeauty > 0.001) {
    float ycbcrSkin = computeSkinMask(c);
    vec3 fMask = u_hasFaceMask > 0.5 ? texture2D(u_faceMask, v_texCoord).rgb : vec3(0.0);
    // Nếu có Face Mask từ MediaPipe: chỉ áp làm đẹp lên đúng khuôn mặt (R), không lem ra gỗ/tường!
    float skin = u_hasFaceMask > 0.5 ? fMask.r * (0.4 + 0.6 * ycbcrSkin) : ycbcrSkin;

    // Mịn da bảo vệ biên cạnh (giữ nguyên mắt, lông mày, môi)
    if (u_skinSmooth > 0.001 && skin > 0.01) {
      vec3 smoothed = bilateralSkinSmooth(v_texCoord, c, u_texelSize, u_skinSmooth);
      c = mix(c, smoothed, skin * u_skinSmooth * 0.88);
    }

    // Giảm quầng thâm / vùng tối cục bộ trên da
    if (u_blemishSoft > 0.001 && skin > 0.01) {
      float lumS = dot(c, vec3(0.299, 0.587, 0.114));
      float darkSkin = (1.0 - smoothstep(0.18, 0.62, lumS)) * skin;
      c += vec3(0.14, 0.12, 0.11) * u_blemishSoft * darkSkin;
    }

    // Sáng đều màu da (nâng sáng nhẹ chỉ trên vùng da)
    if (u_skinBrighten > 0.001 && skin > 0.01) {
      vec3 lifted = pow(clamp(c, 0.001, 1.0), vec3(1.0 - u_skinBrighten * 0.28));
      c = mix(c, lifted, skin * 0.85);
    }

    // Hồng hào tự nhiên cho làn da
    if (u_skinRosy > 0.001 && skin > 0.01) {
      vec3 rosy = vec3(
        c.r + u_skinRosy * 0.065,
        c.g - u_skinRosy * 0.012,
        c.b + u_skinRosy * 0.025
      );
      c = mix(c, clamp(rosy, 0.0, 1.0), skin * 0.85);
    }

    // Son môi tự nhiên (chỉ áp khi MediaPipe nhận diện được vùng môi - kênh G)
    if (u_lipTint > 0.001 && u_hasFaceMask > 0.5 && fMask.g > 0.01) {
      vec3 tintedLip = mix(c * (0.55 + u_lipColor * 0.95), u_lipColor, 0.32);
      c = mix(c, clamp(tintedLip, 0.0, 1.0), fMask.g * u_lipTint * 0.65);
    }

    // Sáng mắt & Trắng răng (ưu tiên vùng mắt B từ MediaPipe nếu có)
    if (u_eyeWhiten > 0.001) {
      float maxC = max(c.r, max(c.g, c.b));
      float minC = min(c.r, min(c.g, c.b));
      float satLow = 1.0 - smoothstep(0.12, 0.36, maxC - minC);
      float brightArea = smoothstep(0.4, 0.88, maxC);
      float whitenMask = u_hasFaceMask > 0.5
        ? max(fMask.b * brightArea, satLow * brightArea * (1.0 - skin) * 0.45)
        : satLow * brightArea * (1.0 - skin * 0.6);
      c = mix(c, vec3(min(1.0, maxC + u_eyeWhiten * 0.12)), whitenMask * u_eyeWhiten * 0.58);
    }

    c = clamp(c, 0.0, 1.0);
  }

  // 1. Clarity (tăng tương phản cục bộ nhẹ 5-tap)
  if (abs(u_clarity) > 0.001) {
    vec3 blurC = (
      texture2D(u_image, v_texCoord + vec2(u_texelSize.x * 2.0, 0.0)).rgb +
      texture2D(u_image, v_texCoord - vec2(u_texelSize.x * 2.0, 0.0)).rgb +
      texture2D(u_image, v_texCoord + vec2(0.0, u_texelSize.y * 2.0)).rgb +
      texture2D(u_image, v_texCoord - vec2(0.0, u_texelSize.y * 2.0)).rgb +
      c
    ) * 0.2;
    float lumC = dot(c, vec3(0.299, 0.587, 0.114));
    float midWeight = 1.0 - abs(lumC - 0.5) * 1.6;
    c += (c - blurC) * u_clarity * 0.85 * max(0.2, midWeight);
  }

  // 2. Exposure & Brightness
  c *= pow(2.0, u_exposure * 1.4);
  c += u_brightness * 0.35;

  // 3. Temperature & Tint
  c.r += u_temperature * 0.14;
  c.b -= u_temperature * 0.14;
  c.g -= u_tint * 0.12;
  c.r += u_tint * 0.05;
  c.b += u_tint * 0.06;

  c = clamp(c, 0.0, 1.0);

  // 4. Highlights, Shadows, Whites, Blacks
  float lum = dot(c, vec3(0.299, 0.587, 0.114));
  float shadowMask = (1.0 - smoothstep(0.0, 0.55, lum));
  float highlightMask = smoothstep(0.45, 1.0, lum);
  float blackMask = (1.0 - smoothstep(0.0, 0.28, lum));
  float whiteMask = smoothstep(0.72, 1.0, lum);

  c += u_shadows * 0.38 * shadowMask;
  c += u_highlights * 0.38 * highlightMask;
  c += u_blacks * 0.28 * blackMask;
  c += u_whites * 0.28 * whiteMask;

  // 5. Dehaze (khử sương mù)
  if (abs(u_dehaze) > 0.001) {
    c = (c - 0.5) * (1.0 + u_dehaze * 0.35) + 0.5 - u_dehaze * 0.08;
  }

  // 6. Contrast
  c = (c - 0.5) * (1.0 + u_contrast * 0.85) + 0.5;
  c = clamp(c, 0.0, 1.0);

  // 7. Tone Curve LUT (RGB + R/G/B)
  float cr = texture2D(u_curveLut, vec2(c.r, 0.5)).r;
  float cg = texture2D(u_curveLut, vec2(c.g, 0.5)).g;
  float cb = texture2D(u_curveLut, vec2(c.b, 0.5)).b;
  c = vec3(cr, cg, cb);

  // 8. HSL 8 màu + Hue/Saturation tổng
  vec3 hsl = rgb2hsl(c);
  if (hsl.y > 0.005) {
    float centers[8];
    centers[0] = 0.0 / 360.0;    // Red
    centers[1] = 30.0 / 360.0;   // Orange
    centers[2] = 60.0 / 360.0;   // Yellow
    centers[3] = 120.0 / 360.0;  // Green
    centers[4] = 180.0 / 360.0;  // Aqua
    centers[5] = 230.0 / 360.0;  // Blue
    centers[6] = 275.0 / 360.0;  // Purple
    centers[7] = 320.0 / 360.0;  // Magenta

    float widths[8];
    widths[0] = 35.0 / 360.0;
    widths[1] = 30.0 / 360.0;
    widths[2] = 42.0 / 360.0;
    widths[3] = 55.0 / 360.0;
    widths[4] = 50.0 / 360.0;
    widths[5] = 48.0 / 360.0;
    widths[6] = 45.0 / 360.0;
    widths[7] = 42.0 / 360.0;

    float dH = 0.0;
    float dS = 0.0;
    float dL = 0.0;

    for (int i = 0; i < 8; i++) {
      float dist = hueDistance(hsl.x, centers[i]);
      float w = max(0.0, 1.0 - dist / widths[i]);
      w = w * w * (3.0 - 2.0 * w); // smoothstep falloff
      dH += u_hslHue[i] * w;
      dS += u_hslSat[i] * w;
      dL += u_hslLum[i] * w;
    }

    hsl.x = fract(hsl.x + dH * 0.08 + u_hue);
    hsl.y = clamp(hsl.y * (1.0 + dS * 0.85) * (1.0 + u_saturation + u_dehaze * 0.22), 0.0, 1.0);
    hsl.z = clamp(hsl.z + dL * 0.28 * hsl.y, 0.0, 1.0);
    c = hsl2rgb(hsl);
  }

  // 9. Sepia & Grayscale
  if (u_sepia > 0.001) {
    vec3 sep = vec3(
      dot(c, vec3(0.393, 0.769, 0.189)),
      dot(c, vec3(0.349, 0.686, 0.168)),
      dot(c, vec3(0.272, 0.534, 0.131))
    );
    c = mix(c, clamp(sep, 0.0, 1.0), u_sepia);
  }
  if (u_grayscale > 0.001) {
    float g = dot(c, vec3(0.299, 0.587, 0.114));
    c = mix(c, vec3(g), u_grayscale);
  }

  // 10. Split Toning (Shadows / Highlights)
  float lum2 = dot(c, vec3(0.299, 0.587, 0.114));
  if (u_shadowStrength > 0.001) {
    float sw = (1.0 - smoothstep(0.05, 0.62, lum2)) * u_shadowStrength * 0.45;
    c = mix(c, max(c, u_shadowColor * 0.85), sw);
  }
  if (u_highlightStrength > 0.001) {
    float hw = smoothstep(0.38, 0.95, lum2) * u_highlightStrength * 0.42;
    c = mix(c, c * (0.65 + u_highlightColor * 0.65), hw);
  }

  // 11. Fade / Matte
  if (u_fade > 0.001) {
    float floorVal = u_fade * 0.19;
    c = mix(vec3(floorVal, floorVal, floorVal + 0.008), vec3(1.0), c);
  }

  // 12. Vignette
  if (u_vignette > 0.001) {
    vec2 distVec = (v_texCoord - 0.5) * 1.45;
    float d = dot(distVec, distVec);
    float vig = 1.0 - smoothstep(0.28, 1.35, d) * u_vignette * 0.82;
    c *= vig;
  }

  // 13. 3D LUT (.cube) Trilinear Interpolation trên GPU
  if (u_hasLut > 0.5 && u_lutIntensity > 0.001 && u_lutSize >= 2.0) {
    vec3 lutC = sampleLut3D(clamp(c, 0.0, 1.0), u_lutSize);
    c = mix(c, lutC, u_lutIntensity);
  }

  // 14. Film Grain
  if (u_grain > 0.001) {
    float n = (randHash(v_texCoord * 1200.0) - 0.5) * u_grain * 0.22;
    c += n;
  }

  gl_FragColor = vec4(clamp(c, 0.0, 1.0), tex.a);
}
`;

function hexToRgbNorm(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return [0, 0, 0];
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  return [
    Number.isFinite(r) ? r : 0,
    Number.isFinite(g) ? g : 0,
    Number.isFinite(b) ? b : 0,
  ];
}

interface WebGLRendererState {
  canvas: HTMLCanvasElement;
  gl: WebGLRenderingContext;
  program: WebGLProgram;
  imageTexture: WebGLTexture;
  lutTexture: WebGLTexture;
  lut3dTexture: WebGLTexture;
  faceMaskTexture: WebGLTexture;
  uniforms: Record<string, WebGLUniformLocation | null>;
  lastImage: HTMLImageElement | null;
  lastImageW: number;
  lastImageH: number;
  lastLutImg: HTMLImageElement | null;
  lastFaceMask: HTMLCanvasElement | null;
  lastCurvesRef: Adjustments['curves'] | null;
}

let cachedRenderer: WebGLRendererState | null = null;
let webglUnavailable = false;

function compileShader(
  gl: WebGLRenderingContext,
  type: number,
  source: string
): WebGLShader | null {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    console.warn('WebGL shader compile error:', gl.getShaderInfoLog(shader));
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

function getWebGLRenderer(): WebGLRendererState | null {
  if (webglUnavailable) return null;
  if (cachedRenderer) return cachedRenderer;

  try {
    const canvas = document.createElement('canvas');
    const gl =
      (canvas.getContext('webgl', {
        premultipliedAlpha: false,
        preserveDrawingBuffer: true,
        antialias: false,
      }) as WebGLRenderingContext | null) ||
      (canvas.getContext('experimental-webgl') as WebGLRenderingContext | null);

    if (!gl) {
      webglUnavailable = true;
      return null;
    }

    const vs = compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER);
    const fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER);
    if (!vs || !fs) {
      webglUnavailable = true;
      return null;
    }

    const program = gl.createProgram();
    if (!program) {
      webglUnavailable = true;
      return null;
    }
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      console.warn('WebGL program link error:', gl.getProgramInfoLog(program));
      webglUnavailable = true;
      return null;
    }

    gl.useProgram(program);

    // Full-screen quad
    const posBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, posBuf);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
      gl.STATIC_DRAW
    );
    const posLoc = gl.getAttribLocation(program, 'a_position');
    gl.enableVertexAttribArray(posLoc);
    gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);

    // TexCoords (flip Y so canvas top matches texture top)
    const texBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, texBuf);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([0, 1, 1, 1, 0, 0, 0, 0, 1, 1, 1, 0]),
      gl.STATIC_DRAW
    );
    const texLoc = gl.getAttribLocation(program, 'a_texCoord');
    gl.enableVertexAttribArray(texLoc);
    gl.vertexAttribPointer(texLoc, 2, gl.FLOAT, false, 0, 0);

    const createTex = () => {
      const t = gl.createTexture()!;
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      return t;
    };

    const imageTexture = createTex();
    const lutTexture = createTex();
    const lut3dTexture = createTex();
    const faceMaskTexture = createTex();

    // Khởi tạo 1 pixel mặc định cho lut3dTexture và faceMaskTexture để tránh warning WebGL
    for (const tex of [lut3dTexture, faceMaskTexture]) {
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.RGBA,
        1,
        1,
        0,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        new Uint8Array([0, 0, 0, 255])
      );
    }

    const uniformNames = [
      'u_image',
      'u_curveLut',
      'u_lut3d',
      'u_faceMask',
      'u_hasFaceMask',
      'u_hasLut',
      'u_lutSize',
      'u_lutIntensity',
      'u_texelSize',
      'u_exposure',
      'u_brightness',
      'u_contrast',
      'u_highlights',
      'u_shadows',
      'u_whites',
      'u_blacks',
      'u_clarity',
      'u_dehaze',
      'u_temperature',
      'u_tint',
      'u_saturation',
      'u_hue',
      'u_sepia',
      'u_grayscale',
      'u_fade',
      'u_vignette',
      'u_grain',
      'u_shadowColor',
      'u_shadowStrength',
      'u_highlightColor',
      'u_highlightStrength',
      'u_hslHue',
      'u_hslSat',
      'u_hslLum',
      'u_skinSmooth',
      'u_skinBrighten',
      'u_skinRosy',
      'u_eyeWhiten',
      'u_blemishSoft',
      'u_lipTint',
      'u_lipColor',
    ];

    const uniforms: Record<string, WebGLUniformLocation | null> = {};
    for (const name of uniformNames) {
      uniforms[name] = gl.getUniformLocation(program, name);
    }

    cachedRenderer = {
      canvas,
      gl,
      program,
      imageTexture,
      lutTexture,
      lut3dTexture,
      faceMaskTexture,
      uniforms,
      lastImage: null,
      lastImageW: 0,
      lastImageH: 0,
      lastLutImg: null,
      lastFaceMask: null,
      lastCurvesRef: null,
    };
    return cachedRenderer;
  } catch (err) {
    console.warn('WebGL init failed, falling back to Canvas 2D:', err);
    webglUnavailable = true;
    return null;
  }
}

/**
 * Render ảnh gốc qua WebGL shader (hỗ trợ Light, Presence, Tone Curve LUT, HSL 8 màu, Split Toning, Fade, Vignette, Grain).
 * Trả về HTMLCanvasElement kết quả, hoặc null nếu trình duyệt không hỗ trợ WebGL (để fallback sang Canvas 2D).
 */
export function renderImageWithWebGL(
  source: HTMLImageElement,
  width: number,
  height: number,
  adj: Adjustments,
  onLutLoaded?: () => void,
  faceMaskCanvas?: HTMLCanvasElement | null
): HTMLCanvasElement | null {
  const r = getWebGLRenderer();
  if (!r) return null;

  const {
    canvas,
    gl,
    program,
    imageTexture,
    lutTexture,
    lut3dTexture,
    faceMaskTexture,
    uniforms,
  } = r;

  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }

  gl.viewport(0, 0, width, height);
  gl.useProgram(program);

  // Nạp ảnh nguồn lên texture unit 0 CHỈ KHI ảnh thay đổi (tránh upload lại mỗi frame kéo slider!)
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, imageTexture);
  if (
    r.lastImage !== source ||
    r.lastImageW !== source.naturalWidth ||
    r.lastImageH !== source.naturalHeight
  ) {
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
    r.lastImage = source;
    r.lastImageW = source.naturalWidth;
    r.lastImageH = source.naturalHeight;
  }
  gl.uniform1i(uniforms.u_image, 0);

  // Nạp bảng LUT Tone Curve 256x1 lên texture unit 1 CHỈ KHI đường cong thay đổi
  gl.activeTexture(gl.TEXTURE1);
  gl.bindTexture(gl.TEXTURE_2D, lutTexture);
  if (r.lastCurvesRef !== adj.curves) {
    const lutData = buildCombinedCurveLutTextureData(adj.curves);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA,
      256,
      1,
      0,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      lutData
    );
    r.lastCurvesRef = adj.curves;
  }
  gl.uniform1i(uniforms.u_curveLut, 1);

  // Nạp 3D LUT texture lên texture unit 2 CHỈ KHI đổi LUT
  gl.activeTexture(gl.TEXTURE2);
  gl.bindTexture(gl.TEXTURE_2D, lut3dTexture);
  let hasLut = 0;
  let lutSize = adj.lutSize ?? 17;
  if (adj.lutUrl && (adj.lutIntensity ?? 100) > 0) {
    const lutImg = getCachedLutImage(adj.lutUrl);
    if (lutImg) {
      if (r.lastLutImg !== lutImg) {
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, lutImg);
        r.lastLutImg = lutImg;
      }
      hasLut = 1;
      lutSize = lutImg.naturalHeight || lutSize;
    } else {
      preloadLutImage(adj.lutUrl)
        .then(() => onLutLoaded?.())
        .catch(() => {});
    }
  }
  gl.uniform1i(uniforms.u_lut3d, 2);
  gl.uniform1f(uniforms.u_hasLut, hasLut);
  gl.uniform1f(uniforms.u_lutSize, lutSize);
  gl.uniform1f(uniforms.u_lutIntensity, (adj.lutIntensity ?? 100) / 100);

  // Nạp Face Mask 3 kênh (MediaPipe) lên texture unit 3 CHỈ KHI mask thay đổi
  gl.activeTexture(gl.TEXTURE3);
  gl.bindTexture(gl.TEXTURE_2D, faceMaskTexture);
  if (faceMaskCanvas) {
    if (r.lastFaceMask !== faceMaskCanvas) {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, faceMaskCanvas);
      r.lastFaceMask = faceMaskCanvas;
    }
    gl.uniform1f(uniforms.u_hasFaceMask, 1);
  } else {
    gl.uniform1f(uniforms.u_hasFaceMask, 0);
  }
  gl.uniform1i(uniforms.u_faceMask, 3);

  gl.uniform2f(uniforms.u_texelSize, 1 / width, 1 / height);
  gl.uniform1f(uniforms.u_exposure, adj.exposure / 100);
  gl.uniform1f(uniforms.u_brightness, adj.brightness / 100);
  gl.uniform1f(uniforms.u_contrast, adj.contrast / 100);
  gl.uniform1f(uniforms.u_highlights, adj.highlights / 100);
  gl.uniform1f(uniforms.u_shadows, adj.shadows / 100);
  gl.uniform1f(uniforms.u_whites, adj.whites / 100);
  gl.uniform1f(uniforms.u_blacks, adj.blacks / 100);
  gl.uniform1f(uniforms.u_clarity, adj.clarity / 100);
  gl.uniform1f(uniforms.u_dehaze, adj.dehaze / 100);
  gl.uniform1f(uniforms.u_temperature, adj.temperature / 100);
  gl.uniform1f(uniforms.u_tint, adj.tint / 100);
  gl.uniform1f(uniforms.u_saturation, adj.saturation / 100);
  gl.uniform1f(uniforms.u_hue, adj.hue / 360);
  gl.uniform1f(uniforms.u_sepia, adj.sepia / 100);
  gl.uniform1f(uniforms.u_grayscale, adj.grayscale / 100);
  gl.uniform1f(uniforms.u_fade, adj.fade / 100);
  gl.uniform1f(uniforms.u_vignette, adj.vignette / 100);
  gl.uniform1f(uniforms.u_grain, adj.grain / 100);

  const [sr, sg, sb] = hexToRgbNorm(adj.shadowColor);
  gl.uniform3f(uniforms.u_shadowColor, sr, sg, sb);
  gl.uniform1f(uniforms.u_shadowStrength, adj.shadowStrength / 100);

  const [hr, hg, hb] = hexToRgbNorm(adj.highlightColor);
  gl.uniform3f(uniforms.u_highlightColor, hr, hg, hb);
  gl.uniform1f(uniforms.u_highlightStrength, adj.highlightStrength / 100);

  const hslHue = new Float32Array(8);
  const hslSat = new Float32Array(8);
  const hslLum = new Float32Array(8);
  HSL_KEYS.forEach((key, idx) => {
    const ch = adj.hsl[key];
    hslHue[idx] = (ch?.hue ?? 0) / 100;
    hslSat[idx] = (ch?.saturation ?? 0) / 100;
    hslLum[idx] = (ch?.luminance ?? 0) / 100;
  });

  gl.uniform1fv(uniforms.u_hslHue, hslHue);
  gl.uniform1fv(uniforms.u_hslSat, hslSat);
  gl.uniform1fv(uniforms.u_hslLum, hslLum);

  const b = adj.beauty;
  gl.uniform1f(uniforms.u_skinSmooth, (b?.skinSmooth ?? 0) / 100);
  gl.uniform1f(uniforms.u_skinBrighten, (b?.skinBrighten ?? 0) / 100);
  gl.uniform1f(uniforms.u_skinRosy, (b?.skinRosy ?? 0) / 100);
  gl.uniform1f(uniforms.u_eyeWhiten, (b?.eyeWhiten ?? 0) / 100);
  gl.uniform1f(uniforms.u_blemishSoft, (b?.blemishSoft ?? 0) / 100);
  gl.uniform1f(uniforms.u_lipTint, (b?.lipTint ?? 0) / 100);
  const [lr, lg, lb] = hexToRgbNorm(b?.lipColor || '#d94668');
  gl.uniform3f(uniforms.u_lipColor, lr, lg, lb);

  gl.drawArrays(gl.TRIANGLES, 0, 6);
  return canvas;
}
