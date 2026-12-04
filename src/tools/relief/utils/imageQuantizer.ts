import type {
  ColorBand,
  FeatureBandWarning,
  FeatureDiagnostics,
  FrameStyle,
  ImageCropSettings,
  ImageGuardrailInfo,
  PrinterBedSplitSettings,
  RestFootSettings,
  TracePrecision,
  TraceSettings,
} from '../types/studio';

export const MIN_SIZE_MM = 100;
export const MAX_SIZE_MM = 500;
export const AUTO_FIT_MAX_MM = 200;

export const MAX_UPLOAD_FILE_BYTES = 20 * 1024 * 1024; // 20 MB
export const MAX_DECODE_DIMENSION = 2048; // Max px per axis
export const MAX_DECODE_PIXELS = 4_194_304; // ~4.2 MP
export const MAX_GRID_CELLS = 420_000; // Caps RAM & worker latency on 500mm High precision

export const DEFAULT_CROP_SETTINGS: ImageCropSettings = {
  fitMode: 'fit',
  zoom: 1,
  panX: 0,
  panY: 0,
};

export const DEFAULT_TRACE_SETTINGS: TraceSettings = {
  preFilterMode: 'bilateral',
  preFilterStrength: 1.5,
  tracePrecision: 'standard',
  curveSmoothness: 65,
  preserveCorners: true,
  detailLevel: 65,
};

export const DEFAULT_BED_SPLIT_SETTINGS: PrinterBedSplitSettings = {
  enabled: false,
  bedWidthMm: 256,
  bedHeightMm: 256,
  purgeReserveMm: 50,
};

export const DEFAULT_REST_FOOT_SETTINGS: RestFootSettings = {
  style: 'none',
  mount: 'backplate-boss',
  count: 1,
  tiltDeg: 15,
  colorHex: '#1C1F26',
  previewOpen: true,
};

export function computeBedSplitPlan(
  pictureWidthMm: number,
  pictureHeightMm: number,
  bedSplit: PrinterBedSplitSettings
): {
  active: boolean;
  usableW: number;
  usableH: number;
  cols: number;
  rows: number;
  totalParts: number;
  partWidthMm: number;
  partHeightMm: number;
} {
  const W = Math.max(MIN_SIZE_MM, Math.min(MAX_SIZE_MM, pictureWidthMm));
  const H = Math.max(MIN_SIZE_MM, Math.min(MAX_SIZE_MM, pictureHeightMm));
  const bedW = Math.max(120, Math.min(600, bedSplit.bedWidthMm || 256));
  const bedH = Math.max(120, Math.min(600, bedSplit.bedHeightMm || 256));
  const reserve = Math.max(0, Math.min(100, bedSplit.purgeReserveMm ?? 50));
  const usableW = Math.max(50, bedW - reserve);
  const usableH = Math.max(50, bedH - reserve);

  if (!bedSplit.enabled) {
    return {
      active: false,
      usableW,
      usableH,
      cols: 1,
      rows: 1,
      totalParts: 1,
      partWidthMm: W,
      partHeightMm: H,
    };
  }

  const cols = Math.max(1, Math.ceil((W - 1e-4) / usableW));
  const rows = Math.max(1, Math.ceil((H - 1e-4) / usableH));
  return {
    active: cols > 1 || rows > 1,
    usableW,
    usableH,
    cols,
    rows,
    totalParts: cols * rows,
    partWidthMm: Number((W / cols).toFixed(2)),
    partHeightMm: Number((H / rows).toFixed(2)),
  };
}

export function gridSizeForNozzle(
  nozzleSizeMm: number,
  precision: TracePrecision = 'standard'
): number {
  const base =
    nozzleSizeMm <= 0.25
      ? 460
      : nozzleSizeMm <= 0.45
        ? 400
        : nozzleSizeMm <= 0.65
          ? 340
          : 280;
  return precision === 'high' ? Math.round(base * 1.6) : base;
}

export function computeGridDims(
  widthMm: number,
  heightMm: number,
  nozzleSizeMm: number,
  precision: TracePrecision = 'standard'
): { gridW: number; gridH: number } {
  const maxRes = gridSizeForNozzle(nozzleSizeMm, precision);
  const w = Math.max(MIN_SIZE_MM, Math.min(MAX_SIZE_MM, widthMm));
  const h = Math.max(MIN_SIZE_MM, Math.min(MAX_SIZE_MM, heightMm));
  let gridW = w >= h ? maxRes : Math.max(120, Math.round((maxRes * w) / h));
  let gridH = h > w ? maxRes : Math.max(120, Math.round((maxRes * h) / w));

  // Enforce memory & worker latency cap
  const total = gridW * gridH;
  if (total > MAX_GRID_CELLS) {
    const scale = Math.sqrt(MAX_GRID_CELLS / total);
    gridW = Math.max(120, Math.floor(gridW * scale));
    gridH = Math.max(120, Math.floor(gridH * scale));
  }
  return { gridW, gridH };
}

/**
 * Computes bounded sample canvas dimensions (max 128px longest edge) matching picture ratio.
 */
export function computeSampleDims(
  widthMm: number,
  heightMm: number,
  maxS = 128
): { sampleW: number; sampleH: number } {
  const sampleW =
    widthMm >= heightMm
      ? maxS
      : Math.max(48, Math.round((maxS * widthMm) / heightMm));
  const sampleH =
    heightMm >= widthMm
      ? maxS
      : Math.max(48, Math.round((maxS * heightMm) / widthMm));
  return { sampleW, sampleH };
}

/**
 * Automatically fits picture dimensions (mm) to match the image's natural aspect ratio,
 * staying within maxSideMm (default 200mm per side) and >= 100mm minimum.
 */
export function computeAutoFitDimensionsMm(
  imgWidth: number,
  imgHeight: number,
  maxSideMm = AUTO_FIT_MAX_MM
): { widthMm: number; heightMm: number } {
  const iw = Math.max(1, imgWidth);
  const ih = Math.max(1, imgHeight);
  const cap = Math.max(MIN_SIZE_MM, Math.min(MAX_SIZE_MM, maxSideMm));
  if (iw >= ih) {
    return {
      widthMm: cap,
      heightMm: Math.max(MIN_SIZE_MM, Math.min(cap, Math.round((cap * ih) / iw))),
    };
  }
  return {
    widthMm: Math.max(MIN_SIZE_MM, Math.min(cap, Math.round((cap * iw) / ih))),
    heightMm: cap,
  };
}

export function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '').trim();
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  const num = parseInt(full, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

export function rgbToHex(r: number, g: number, b: number): string {
  const toHex = (v: number) =>
    Math.max(0, Math.min(255, Math.round(v)))
      .toString(16)
      .padStart(2, '0')
      .toUpperCase();
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

export function relativeLuminance(r: number, g: number, b: number): number {
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

// sRGB -> CIELAB (D65) for perceptually accurate color matching
export function rgbToLab(r: number, g: number, b: number): [number, number, number] {
  const toLin = (c: number) => {
    const v = c / 255;
    return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  };
  const lr = toLin(r);
  const lg = toLin(g);
  const lb = toLin(b);

  const x = (lr * 0.4124564 + lg * 0.3575761 + lb * 0.1804375) / 0.95047;
  const y = (lr * 0.2126729 + lg * 0.7151522 + lb * 0.072175) / 1.0;
  const z = (lr * 0.0193339 + lg * 0.119192 + lb * 0.9503041) / 1.08883;

  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const fx = f(x);
  const fy = f(y);
  const fz = f(z);

  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
}

/**
 * Perceptual CIELAB squared distance with slight chroma emphasis so distinct hues
 * (e.g. olive/sage green vs terracotta brown, or golden sun vs cream sky) never collapse together.
 */
export function labDistSq(
  l1: number,
  a1: number,
  b1: number,
  l2: number,
  a2: number,
  b2: number
): number {
  const dl = l1 - l2;
  const da = a1 - a2;
  const db = b1 - b2;
  return dl * dl + 1.45 * (da * da + db * db);
}

export function colorDistSq(
  r1: number,
  g1: number,
  b1: number,
  r2: number,
  g2: number,
  b2: number
): number {
  const [l1, a1, lb1] = rgbToLab(r1, g1, b1);
  const [l2, a2, lb2] = rgbToLab(r2, g2, b2);
  return labDistSq(l1, a1, lb1, l2, a2, lb2);
}

export function svgToDataUrl(svg: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to load image source.'));
    img.src = src;
  });
}

/**
 * Loads an uploaded image file locally in the browser with strict size & pixel-budget guardrails.
 * Oversized images (>2048px or >4.2MP) are cleanly downsampled on canvas to prevent OOM.
 */
export async function loadBoundedImageFromFile(file: File): Promise<{
  img: HTMLImageElement;
  previewUrl: string;
  isSvg: boolean;
  guardrail: ImageGuardrailInfo;
}> {
  if (file.size > MAX_UPLOAD_FILE_BYTES) {
    const mb = (file.size / (1024 * 1024)).toFixed(1);
    throw new Error(
      `File size (${mb} MB) exceeds the 20 MB local memory safety limit.`
    );
  }

  const allowedMime =
    file.type === '' ||
    /^image\/(png|jpeg|jpg|webp|svg\+xml|gif|bmp)$/i.test(file.type);
  if (!allowedMime) {
    throw new Error('Unsupported file type. Please choose a PNG, JPG, WebP, or SVG image.');
  }

  const isSvg =
    file.type.includes('svg') || file.name.toLowerCase().endsWith('.svg');

  const rawUrl = URL.createObjectURL(file);
  try {
    const rawImg = await loadImageElement(rawUrl);
    const origW = rawImg.naturalWidth || rawImg.width || 200;
    const origH = rawImg.naturalHeight || rawImg.height || 200;

    const dimScale = Math.min(
      1,
      MAX_DECODE_DIMENSION / origW,
      MAX_DECODE_DIMENSION / origH
    );
    const pxBudgetScale = Math.sqrt(
      Math.min(1, MAX_DECODE_PIXELS / Math.max(1, origW * origH))
    );
    const scale = Math.min(dimScale, pxBudgetScale);

    if (scale < 0.999) {
      const targetW = Math.max(32, Math.round(origW * scale));
      const targetH = Math.max(32, Math.round(origH * scale));
      const canvas = document.createElement('canvas');
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Unable to allocate bounded resize canvas.');
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(rawImg, 0, 0, targetW, targetH);
      const boundedDataUrl = canvas.toDataURL('image/png');
      const boundedImg = await loadImageElement(boundedDataUrl);
      return {
        img: boundedImg,
        previewUrl: boundedDataUrl,
        isSvg: false,
        guardrail: {
          originalWidth: origW,
          originalHeight: origH,
          decodedWidth: targetW,
          decodedHeight: targetH,
          fileBytes: file.size,
          wasDownsampled: true,
          note: `Resized locally from ${origW}×${origH}px to ${targetW}×${targetH}px (4.2 MP memory cap).`,
        },
      };
    }

    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result ?? ''));
      reader.onerror = () => reject(new Error('Failed to read image file.'));
      reader.readAsDataURL(file);
    });
    const decodedImg = await loadImageElement(dataUrl);
    return {
      img: decodedImg,
      previewUrl: dataUrl,
      isSvg,
      guardrail: {
        originalWidth: origW,
        originalHeight: origH,
        decodedWidth: origW,
        decodedHeight: origH,
        fileBytes: file.size,
        wasDownsampled: false,
        note: null,
      },
    };
  } finally {
    URL.revokeObjectURL(rawUrl);
  }
}

function sampleEdgeBackgroundColor(img: HTMLImageElement): string {
  try {
    const c = document.createElement('canvas');
    c.width = 24;
    c.height = 24;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    if (!ctx) return '#FFFFFF';
    ctx.drawImage(img, 0, 0, 24, 24);
    const d = ctx.getImageData(0, 0, 24, 24).data;
    const pts = [
      0,
      23 * 4,
      23 * 24 * 4,
      (23 * 24 + 23) * 4,
      12 * 4,
      (23 * 24 + 12) * 4,
    ];
    let r = 0;
    let g = 0;
    let b = 0;
    let cnt = 0;
    for (const p of pts) {
      if (d[p + 3] > 200) {
        r += d[p];
        g += d[p + 1];
        b += d[p + 2];
        cnt++;
      }
    }
    if (cnt === 0) return '#FFFFFF';
    return rgbToHex(r / cnt, g / cnt, b / cnt);
  } catch {
    return '#FFFFFF';
  }
}

export function drawCroppedImage(
  img: HTMLImageElement,
  targetW: number,
  targetH: number,
  crop: ImageCropSettings,
  smoothing: boolean
): ImageData {
  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Unable to create 2D canvas context.');

  ctx.fillStyle = sampleEdgeBackgroundColor(img);
  ctx.fillRect(0, 0, targetW, targetH);
  ctx.imageSmoothingEnabled = smoothing;
  ctx.imageSmoothingQuality = smoothing ? 'high' : 'low';

  const iw = img.naturalWidth || img.width || targetW;
  const ih = img.naturalHeight || img.height || targetH;

  const containScale = Math.min(targetW / iw, targetH / ih);
  const coverScale = Math.max(targetW / iw, targetH / ih);

  const scale =
    crop.fitMode === 'fill'
      ? coverScale
      : crop.fitMode === 'custom'
        ? containScale * Math.max(0.4, Math.min(4.0, crop.zoom))
        : containScale;

  const drawW = iw * scale;
  const drawH = ih * scale;

  const panRangeX = Math.max(Math.abs(drawW - targetW) * 0.5, targetW * 0.35);
  const panRangeY = Math.max(Math.abs(drawH - targetH) * 0.5, targetH * 0.35);

  const dx =
    (targetW - drawW) * 0.5 +
    (crop.fitMode === 'custom' ? crop.panX * panRangeX : 0);
  const dy =
    (targetH - drawH) * 0.5 +
    (crop.fitMode === 'custom' ? crop.panY * panRangeY : 0);

  ctx.drawImage(img, dx, dy, drawW, drawH);
  return ctx.getImageData(0, 0, targetW, targetH);
}

/**
 * Separable 5x5 Gaussian pre-filter [1, 4, 6, 4, 1]/16 applied directly to the
 * 2D RGBA image BEFORE palette clustering and layer separation so JPEG ringing,
 * jagged edges, and micro-specks smooth cleanly into crisp contours.
 */
export function applyGaussianBlur2D(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  passes = 1
): Uint8ClampedArray {
  if (passes <= 0 || width < 5 || height < 5) {
    return rgba;
  }

  let src = new Uint8ClampedArray(rgba);
  const tmp = new Float32Array(width * height * 3);
  const dst = new Uint8ClampedArray(rgba.length);

  for (let pass = 0; pass < passes; pass++) {
    // Horizontal 5-tap pass
    for (let r = 0; r < height; r++) {
      const rowOff = r * width;
      for (let c = 0; c < width; c++) {
        const c0 = Math.max(0, c - 2);
        const c1 = Math.max(0, c - 1);
        const c2 = c;
        const c3 = Math.min(width - 1, c + 1);
        const c4 = Math.min(width - 1, c + 2);

        const p0 = (rowOff + c0) * 4;
        const p1 = (rowOff + c1) * 4;
        const p2 = (rowOff + c2) * 4;
        const p3 = (rowOff + c3) * 4;
        const p4 = (rowOff + c4) * 4;

        const outIdx = (rowOff + c) * 3;
        tmp[outIdx] =
          (src[p0] + src[p1] * 4 + src[p2] * 6 + src[p3] * 4 + src[p4]) / 16;
        tmp[outIdx + 1] =
          (src[p0 + 1] +
            src[p1 + 1] * 4 +
            src[p2 + 1] * 6 +
            src[p3 + 1] * 4 +
            src[p4 + 1]) /
          16;
        tmp[outIdx + 2] =
          (src[p0 + 2] +
            src[p1 + 2] * 4 +
            src[p2 + 2] * 6 +
            src[p3 + 2] * 4 +
            src[p4 + 2]) /
          16;
      }
    }

    // Vertical 5-tap pass
    for (let r = 0; r < height; r++) {
      const r0 = Math.max(0, r - 2) * width;
      const r1 = Math.max(0, r - 1) * width;
      const r2 = r * width;
      const r3 = Math.min(height - 1, r + 1) * width;
      const r4 = Math.min(height - 1, r + 2) * width;

      for (let c = 0; c < width; c++) {
        const q0 = (r0 + c) * 3;
        const q1 = (r1 + c) * 3;
        const q2 = (r2 + c) * 3;
        const q3 = (r3 + c) * 3;
        const q4 = (r4 + c) * 3;

        const outP = (r2 + c) * 4;
        dst[outP] = Math.round(
          (tmp[q0] + tmp[q1] * 4 + tmp[q2] * 6 + tmp[q3] * 4 + tmp[q4]) / 16
        );
        dst[outP + 1] = Math.round(
          (tmp[q0 + 1] +
            tmp[q1 + 1] * 4 +
            tmp[q2 + 1] * 6 +
            tmp[q3 + 1] * 4 +
            tmp[q4 + 1]) /
            16
        );
        dst[outP + 2] = Math.round(
          (tmp[q0 + 2] +
            tmp[q1 + 2] * 4 +
            tmp[q2 + 2] * 6 +
            tmp[q3 + 2] * 4 +
            tmp[q4 + 2]) /
            16
        );
        dst[outP + 3] = src[outP + 3];
      }
    }

    if (pass + 1 < passes) {
      src = new Uint8ClampedArray(dst);
    }
  }

  return dst;
}

/**
 * Fast Edge-Preserving 5x5 Bilateral Filter applied to the original 2D RGBA image.
 * Smooths interior JPEG artifacts, grain, and micro-gradients while preserving sharp color
 * boundaries so thin features (arms, outlines, stars) do not bleed into transition halos.
 */
export function applyBilateralFilter2D(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  passes = 1,
  sigmaColor = 32
): Uint8ClampedArray {
  if (passes <= 0 || width < 5 || height < 5) {
    return rgba;
  }

  // Precompute range weight LUT over squared RGB distance quantized by 64 (max 3*255^2 = 195075 -> 3049 bins)
  const invTwoSigmaSq = 1 / (2 * sigmaColor * sigmaColor * 3);
  const rangeLut = new Float32Array(3050);
  for (let i = 0; i < rangeLut.length; i++) {
    rangeLut[i] = Math.exp(-(i * 64) * invTwoSigmaSq);
  }

  // 5x5 spatial Gaussian weights
  const k1d = [0.25, 0.65, 1.0, 0.65, 0.25];
  const spatial = new Float32Array(25);
  for (let dr = -2; dr <= 2; dr++) {
    for (let dc = -2; dc <= 2; dc++) {
      spatial[(dr + 2) * 5 + (dc + 2)] = k1d[dr + 2] * k1d[dc + 2];
    }
  }

  let src = new Uint8ClampedArray(rgba);
  const dst = new Uint8ClampedArray(rgba.length);

  for (let pass = 0; pass < passes; pass++) {
    for (let r = 0; r < height; r++) {
      for (let c = 0; c < width; c++) {
        const pCenter = (r * width + c) * 4;
        const cr = src[pCenter];
        const cg = src[pCenter + 1];
        const cb = src[pCenter + 2];

        let sumR = 0;
        let sumG = 0;
        let sumB = 0;
        let sumW = 0;

        for (let dr = -2; dr <= 2; dr++) {
          const rr = r + dr < 0 ? 0 : r + dr >= height ? height - 1 : r + dr;
          const rowOff = rr * width;
          const spRow = (dr + 2) * 5;
          for (let dc = -2; dc <= 2; dc++) {
            const cc = c + dc < 0 ? 0 : c + dc >= width ? width - 1 : c + dc;
            const pNb = (rowOff + cc) * 4;
            const nr = src[pNb];
            const ng = src[pNb + 1];
            const nb = src[pNb + 2];

            const drVal = nr - cr;
            const dgVal = ng - cg;
            const dbVal = nb - cb;
            const distBin = Math.min(
              3049,
              (drVal * drVal + dgVal * dgVal + dbVal * dbVal) >> 6
            );
            const w = spatial[spRow + (dc + 2)] * rangeLut[distBin];

            sumR += nr * w;
            sumG += ng * w;
            sumB += nb * w;
            sumW += w;
          }
        }

        const invW = sumW > 0 ? 1 / sumW : 1;
        dst[pCenter] = Math.round(sumR * invW);
        dst[pCenter + 1] = Math.round(sumG * invW);
        dst[pCenter + 2] = Math.round(sumB * invW);
        dst[pCenter + 3] = src[pCenter + 3];
      }
    }
    if (pass + 1 < passes) {
      src = new Uint8ClampedArray(dst);
    }
  }

  return dst;
}

export function applyPreFilter2D(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  isSvg: boolean,
  trace: TraceSettings = DEFAULT_TRACE_SETTINGS
): Uint8ClampedArray {
  if (isSvg || trace.preFilterMode === 'none' || trace.preFilterStrength <= 0.05) {
    return rgba;
  }
  const passes = trace.preFilterStrength >= 2.2 ? 2 : 1;
  if (trace.preFilterMode === 'gaussian') {
    return applyGaussianBlur2D(rgba, width, height, passes);
  }
  // Bilateral edge-preserving filter: scale color sigma gently with strength
  const sigmaColor = 20 + trace.preFilterStrength * 10;
  return applyBilateralFilter2D(rgba, width, height, passes, sigmaColor);
}

const PALETTE_LABELS = [
  'Base PLA',
  'Layer 2 PLA',
  'Layer 3 PLA',
  'Layer 4 PLA',
  'Layer 5 PLA',
  'Layer 6 PLA',
  'Layer 7 PLA',
  'Top Highlight PLA',
];

function nameColorHex(r: number, g: number, b: number, roleIdx: number): string {
  const [L, a, lb] = rgbToLab(r, g, b);
  const chroma = Math.hypot(a, lb);
  if (chroma < 12) {
    if (L < 22) return 'Charcoal Black PLA';
    if (L < 45) return 'Slate Dark PLA';
    if (L < 74) return 'Warm Grey PLA';
    return 'Ivory White PLA';
  }
  const hue = (Math.atan2(lb, a) * 180) / Math.PI; // -180..180
  if (hue >= -20 && hue < 24) return L < 52 ? 'Terracotta Red PLA' : 'Coral Red PLA';
  if (hue >= 24 && hue < 56) {
    if (L < 45) return 'Rust Brown PLA';
    if (L > 76 && chroma < 38) return 'Soft Peach PLA';
    return 'Warm Orange PLA';
  }
  if (hue >= 56 && hue < 96) {
    if (L < 68 && chroma > 35) return 'Golden Ochre PLA';
    if (L >= 68 && chroma > 35) return 'Signal Gold PLA';
    return 'Warm Cream PLA';
  }
  if (hue >= 96 && hue < 160) return L < 38 ? 'Forest Olive PLA' : 'Sage Green PLA';
  if (hue >= 160 || hue < -115) return 'Teal Blue PLA';
  if (hue >= -115 && hue < -50) return L < 58 ? 'Cobalt Blue PLA' : 'Sky Blue PLA';
  return PALETTE_LABELS[roleIdx] || `Band ${roleIdx + 1} PLA`;
}

export interface SampleAnalysis {
  sampleW: number;
  sampleH: number;
  allRgb: Array<[number, number, number, number, number, number, boolean]>;
  buckets: Array<{
    r: number;
    g: number;
    b: number;
    L: number;
    a: number;
    lb: number;
    weight: number;
  }>;
}

export function buildSampleAnalysisFromRgba(
  rgba: Uint8ClampedArray,
  sampleW: number,
  sampleH: number,
  applyPreFilter: boolean,
  trace: TraceSettings = DEFAULT_TRACE_SETTINGS
): SampleAnalysis {
  const data = applyPreFilter
    ? applyPreFilter2D(rgba, sampleW, sampleH, false, trace)
    : rgba;

  const flatSamples: Array<[number, number, number, number, number, number, boolean]> = [];
  const allRgb: Array<[number, number, number, number, number, number, boolean]> = [];

  for (let r = 0; r < sampleH; r++) {
    for (let c = 0; c < sampleW; c++) {
      const p = (r * sampleW + c) * 4;
      if (data[p + 3] < 20) continue;
      const cr = data[p];
      const cg = data[p + 1];
      const cb = data[p + 2];
      const [L, a, lb] = rgbToLab(cr, cg, cb);
      const onPerim = r <= 1 || r >= sampleH - 2 || c <= 1 || c >= sampleW - 2;
      allRgb.push([cr, cg, cb, L, a, lb, onPerim]);

      let maxGrad = 0;
      if (c + 1 < sampleW) {
        const q = p + 4;
        maxGrad = Math.max(
          maxGrad,
          Math.abs(cr - data[q]) +
            Math.abs(cg - data[q + 1]) +
            Math.abs(cb - data[q + 2])
        );
      }
      if (r + 1 < sampleH) {
        const q = p + sampleW * 4;
        maxGrad = Math.max(
          maxGrad,
          Math.abs(cr - data[q]) +
            Math.abs(cg - data[q + 1]) +
            Math.abs(cb - data[q + 2])
        );
      }
      if (maxGrad < 26) {
        flatSamples.push([cr, cg, cb, L, a, lb, onPerim]);
      }
    }
  }

  const chosen =
    flatSamples.length >= Math.max(120, allRgb.length * 0.2)
      ? flatSamples
      : allRgb;

  // Quantize into perceptual CIELAB grid bins (step ~6 L, ~6 a, ~6 b) so distinct small hues stand cleanly on their own
  const binMap = new Map<
    string,
    { rSum: number; gSum: number; bSum: number; count: number }
  >();
  for (const [r, g, b, L, a, lb] of chosen) {
    const key = `${Math.round(L / 6)}_${Math.round(a / 6)}_${Math.round(lb / 6)}`;
    let bkt = binMap.get(key);
    if (!bkt) {
      bkt = { rSum: 0, gSum: 0, bSum: 0, count: 0 };
      binMap.set(key, bkt);
    }
    bkt.rSum += r;
    bkt.gSum += g;
    bkt.bSum += b;
    bkt.count++;
  }

  const buckets = Array.from(binMap.values())
    .map((b) => {
      const r = b.rSum / b.count;
      const g = b.gSum / b.count;
      const bl = b.bSum / b.count;
      const [L, a, lb] = rgbToLab(r, g, bl);
      return { r, g, b: bl, L, a, lb, weight: b.count };
    })
    .sort((a, b) => b.weight - a.weight);

  return { sampleW, sampleH, allRgb, buckets };
}

interface ClusterStats {
  rgb: [number, number, number];
  lab: [number, number, number];
  areaFrac: number;
  perimFrac: number;
  bgContactFrac: number;
  avgYFrac: number;
}

/**
 * Runs CIELAB color clustering + full Back-to-Front layer sequence optimization
 * for a requested colorCount (2..8), plus quality metrics for auto-suggestion.
 */
export function determinePaletteAndSequenceFromAnalysis(
  analysis: SampleAnalysis,
  colorCount: number
): {
  bands: ColorBand[];
  p95DeltaE: number;
  meanDeltaE: number;
  minPairDeltaE: number;
  minAreaFrac: number;
} {
  const k = Math.max(2, Math.min(8, Math.round(colorCount)));
  const { sampleW, sampleH, allRgb, buckets } = analysis;

  if (buckets.length === 0 || allRgb.length === 0) {
    return {
      bands: [
        { id: 'band-0', name: 'Charcoal Black PLA', hex: '#141519', layers: 4 },
        { id: 'band-1', name: 'Ivory White PLA', hex: '#F4F4EF', layers: 4 },
      ],
      p95DeltaE: 0,
      meanDeltaE: 0,
      minPairDeltaE: 80,
      minAreaFrac: 0.5,
    };
  }

  // Seed first centroid with most frequent interior region
  const centroids: Array<{
    r: number;
    g: number;
    b: number;
    L: number;
    a: number;
    lb: number;
  }> = [
    {
      r: buckets[0].r,
      g: buckets[0].g,
      b: buckets[0].b,
      L: buckets[0].L,
      a: buckets[0].a,
      lb: buckets[0].lb,
    },
  ];

  // Farthest-point CIELAB seeding: strongly favors genuinely distinct hues/features
  // (such as cactus right arm & golden sun) over splitting smooth sky gradients
  while (centroids.length < k) {
    let bestBucket = buckets[0];
    let bestScore = -1;
    for (const bkt of buckets) {
      let minD = Infinity;
      for (const c of centroids) {
        const d = labDistSq(bkt.L, bkt.a, bkt.lb, c.L, c.a, c.lb);
        if (d < minD) minD = d;
      }
      // Near-duplicate gradient suppression (< ~18 DeltaE) so distinct minority colors are captured first
      const distinctPenalty = minD < 324 ? 0.02 : minD < 625 ? 0.25 : 1.0;
      // Sublinear weight so small distinct objects (e.g. 1.5-3% cactus arm / sun) win over gradient shades
      const score = minD * Math.pow(bkt.weight, 0.22) * distinctPenalty;
      if (score > bestScore) {
        bestScore = score;
        bestBucket = bkt;
      }
    }
    centroids.push({
      r: bestBucket.r,
      g: bestBucket.g,
      b: bestBucket.b,
      L: bestBucket.L,
      a: bestBucket.a,
      lb: bestBucket.lb,
    });
  }

  // 16 weighted K-Means iterations in CIELAB space (clamped against drifting tiny distinct colors into huge neighbors)
  for (let iter = 0; iter < 16; iter++) {
    const sums = Array.from({ length: k }, () => [0, 0, 0, 0, 0, 0, 0]);
    for (const bkt of buckets) {
      let bestC = 0;
      let bestD = Infinity;
      for (let cIdx = 0; cIdx < k; cIdx++) {
        const c = centroids[cIdx];
        const d = labDistSq(bkt.L, bkt.a, bkt.lb, c.L, c.a, c.lb);
        if (d < bestD) {
          bestD = d;
          bestC = cIdx;
        }
      }
      sums[bestC][0] += bkt.r * bkt.weight;
      sums[bestC][1] += bkt.g * bkt.weight;
      sums[bestC][2] += bkt.b * bkt.weight;
      sums[bestC][3] += bkt.L * bkt.weight;
      sums[bestC][4] += bkt.a * bkt.weight;
      sums[bestC][5] += bkt.lb * bkt.weight;
      sums[bestC][6] += bkt.weight;
    }
    for (let cIdx = 0; cIdx < k; cIdx++) {
      const w = sums[cIdx][6];
      if (w > 0) {
        const nr = sums[cIdx][0] / w;
        const ng = sums[cIdx][1] / w;
        const nb = sums[cIdx][2] / w;
        const [nL, na, nlb] = rgbToLab(nr, ng, nb);
        centroids[cIdx] = { r: nr, g: ng, b: nb, L: nL, a: na, lb: nlb };
      }
    }
  }

  // Assign every pixel on sample grid to analyze region layout, depth & quality
  const totalPx = sampleW * sampleH;
  const labels = new Uint8Array(totalPx);
  const deltaErrors: number[] = [];
  const totalCounts = new Uint32Array(k);
  const perimCounts = new Uint32Array(k);
  const ySums = new Float64Array(k);
  let totalPerim = 0;
  let sumErr = 0;

  for (let idx = 0; idx < allRgb.length; idx++) {
    const [r, g, b, L, a, lb, onPerim] = allRgb[idx];
    let bestC = 0;
    let bestD = Infinity;
    for (let cIdx = 0; cIdx < k; cIdx++) {
      const c = centroids[cIdx];
      const d = labDistSq(L, a, lb, c.L, c.a, c.lb);
      if (d < bestD) {
        bestD = d;
        bestC = cIdx;
      }
    }
    labels[idx] = bestC;
    totalCounts[bestC]++;
    ySums[bestC] += Math.floor(idx / sampleW) / Math.max(1, sampleH - 1);
    if (onPerim) {
      perimCounts[bestC]++;
      totalPerim++;
    }
    const de = Math.sqrt(bestD);
    deltaErrors.push(de);
    sumErr += de;
  }

  deltaErrors.sort((x, y) => x - y);
  const p95DeltaE = deltaErrors[Math.min(deltaErrors.length - 1, Math.floor(deltaErrors.length * 0.95))] ?? 0;
  const meanDeltaE = sumErr / Math.max(1, deltaErrors.length);

  let minPairDeltaE = Infinity;
  for (let i = 0; i < k; i++) {
    for (let j = i + 1; j < k; j++) {
      const d = Math.sqrt(
        labDistSq(
          centroids[i].L,
          centroids[i].a,
          centroids[i].lb,
          centroids[j].L,
          centroids[j].a,
          centroids[j].lb
        )
      );
      if (d < minPairDeltaE) minPairDeltaE = d;
    }
  }

  // Pick Band 0 (Back / Baseplate): dominant perimeter + broad background region
  let bgIdx = 0;
  let bestBgScore = -1;
  for (let i = 0; i < k; i++) {
    const areaFrac = totalCounts[i] / Math.max(1, allRgb.length);
    const perimFrac = perimCounts[i] / Math.max(1, totalPerim);
    // Strong preference for colors forming the canvas edge/backdrop
    const score = perimFrac * 0.65 + areaFrac * 0.35;
    if (perimFrac >= 0.22 && areaFrac >= 0.16 && score > bestBgScore) {
      bestBgScore = score;
      bgIdx = i;
    }
  }
  if (bestBgScore < 0) {
    // Fallback if image is edge-to-edge collage with no clear perimeter bg: pick largest area dark/neutral foundation
    for (let i = 0; i < k; i++) {
      const areaFrac = totalCounts[i] / Math.max(1, allRgb.length);
      if (areaFrac > bestBgScore) {
        bestBgScore = areaFrac;
        bgIdx = i;
      }
    }
  }

  // Measure how strongly each remaining region touches Band 0 vs sits enclosed inside foreground
  const bgBoundaryCount = new Uint32Array(k);
  const totalBoundaryCount = new Uint32Array(k);
  for (let r = 0; r < sampleH; r++) {
    for (let c = 0; c < sampleW; c++) {
      const idx = r * sampleW + c;
      if (idx >= allRgb.length) continue;
      const self = labels[idx];
      const nbs = [
        c + 1 < sampleW ? labels[idx + 1] : self,
        r + 1 < sampleH && idx + sampleW < allRgb.length ? labels[idx + sampleW] : self,
      ];
      for (const nb of nbs) {
        if (nb !== self) {
          totalBoundaryCount[self]++;
          totalBoundaryCount[nb]++;
          if (nb === bgIdx) bgBoundaryCount[self]++;
          if (self === bgIdx) bgBoundaryCount[nb]++;
        }
      }
    }
  }

  const stats: ClusterStats[] = centroids.map((c, idx) => {
    const areaFrac = totalCounts[idx] / Math.max(1, allRgb.length);
    const perimFrac = perimCounts[idx] / Math.max(1, totalPerim);
    return {
      rgb: [c.r, c.g, c.b],
      lab: [c.L, c.a, c.lb],
      areaFrac,
      perimFrac,
      bgContactFrac: bgBoundaryCount[idx] / Math.max(1, totalBoundaryCount[idx]),
      avgYFrac: ySums[idx] / Math.max(1, totalCounts[idx]),
    };
  });

  // Layer determination & Back -> Front ordering:
  // Band 0 = Background baseplate.
  // Remaining bands: broader / perimeter-anchored strata (hills, sky bands, broad shadows) sit nearer the back,
  // while compact interior focal subjects (sun, cactus body/arms, highlights) sit nearer the front so they pop cleanly in relief!
  const remaining = stats
    .map((st, idx) => ({ st, origIdx: idx }))
    .filter(({ origIdx }) => origIdx !== bgIdx);

  remaining.sort((a, b) => {
    // Score: positive = more "foreground/front", lower = more "backdrop/back"
    const depthScore = (s: ClusterStats) => {
      // Broad perimeter-touching regions sit further back; compact interior shapes sit further forward
      const perimeterPullBack = s.perimFrac * 1.35;
      const broadAreaPullBack = Math.min(0.35, s.areaFrac) * 1.6;
      // Objects lower down in landscape (foreground hills) vs sky/top bg
      const interiorPop = s.perimFrac < 0.04 ? 0.38 : 0;
      const contrastFromBg =
        Math.sqrt(
          labDistSq(
            s.lab[0],
            s.lab[1],
            s.lab[2],
            stats[bgIdx].lab[0],
            stats[bgIdx].lab[1],
            stats[bgIdx].lab[2]
          )
        ) / 140;
      return interiorPop + contrastFromBg * 0.45 - perimeterPullBack - broadAreaPullBack;
    };

    const da = depthScore(a.st);
    const db = depthScore(b.st);
    if (Math.abs(da - db) > 0.08) return da - db;
    // Tie-break with brightness progression
    return a.st.lab[0] - b.st.lab[0];
  });

  const ordered = [stats[bgIdx], ...remaining.map((r) => r.st)];
  const stamp = Date.now();
  const minAreaFrac = ordered.reduce((m, item) => Math.min(m, item.areaFrac), 1);

  const bands: ColorBand[] = ordered.map((item, idx) => {
    const r = Math.round(item.rgb[0]);
    const g = Math.round(item.rgb[1]);
    const b = Math.round(item.rgb[2]);
    return {
      id: `band-${stamp}-${idx}`,
      name: nameColorHex(r, g, b, idx),
      hex: rgbToHex(r, g, b),
      layers: idx === 0 ? 4 : item.areaFrac > 0.14 ? 4 : 3,
    };
  });

  return {
    bands,
    p95DeltaE,
    meanDeltaE,
    minPairDeltaE,
    minAreaFrac,
  };
}

/**
 * Pure worker-safe composition suggestion from an already-cropped RGBA buffer.
 */
export function suggestCompositionFromRgba(
  rgba: Uint8ClampedArray,
  sampleW: number,
  sampleH: number,
  isSvg = false,
  trace: TraceSettings = DEFAULT_TRACE_SETTINGS
): {
  suggestedCount: number;
  bands: ColorBand[];
  rationale: string;
} {
  const analysis = buildSampleAnalysisFromRgba(
    rgba,
    sampleW,
    sampleH,
    !isSvg,
    trace
  );

  const candidates = [2, 3, 4, 5, 6, 7, 8].map((k) => ({
    k,
    ...determinePaletteAndSequenceFromAnalysis(analysis, k),
  }));

  // Pick the optimal k:
  // Stop adding colors once p95 perceptual error is already low (<= 11.5)
  // OR further splitting yields a near-duplicate shade (minPairDeltaE < 15.5) or speck (< 0.45% area).
  let best = candidates[0];
  for (let i = 1; i < candidates.length; i++) {
    const prev = best;
    const curr = candidates[i];

    const addsDistinctColor =
      curr.minPairDeltaE >= 15.5 && curr.minAreaFrac >= 0.0045;
    const addsVividRegion =
      curr.minPairDeltaE >= 20.0 && curr.minAreaFrac >= 0.015;
    const prevAlreadyClean = prev.p95DeltaE <= 10.5 && prev.meanDeltaE <= 5.2;
    const strongImprovement =
      prev.p95DeltaE - curr.p95DeltaE >= 2.0 ||
      prev.meanDeltaE - curr.meanDeltaE >= 0.85 ||
      (addsVividRegion && prev.meanDeltaE - curr.meanDeltaE >= 0.35);

    if (
      !prevAlreadyClean &&
      (addsDistinctColor || curr.p95DeltaE < prev.p95DeltaE - 4.0) &&
      strongImprovement
    ) {
      best = curr;
    } else if (
      prev.p95DeltaE > 15 &&
      addsDistinctColor &&
      prev.p95DeltaE - curr.p95DeltaE >= 1.2
    ) {
      best = curr;
    } else {
      break;
    }
  }

  return {
    suggestedCount: best.k,
    bands: best.bands,
    rationale: `Auto-detected ${best.k} distinct color layers (ΔE95=${best.p95DeltaE.toFixed(1)}) using ${trace.preFilterMode === 'bilateral' ? 'edge-smart bilateral' : trace.preFilterMode} pre-filtering, ordered Back → Front.`,
  };
}

/**
 * Pure worker-safe palette extraction for a requested color count (2..8).
 */
export function extractPaletteFromRgba(
  rgba: Uint8ClampedArray,
  sampleW: number,
  sampleH: number,
  colorCount: number,
  isSvg = false,
  trace: TraceSettings = DEFAULT_TRACE_SETTINGS
): ColorBand[] {
  const k = Math.max(2, Math.min(8, Math.round(colorCount)));
  const analysis = buildSampleAnalysisFromRgba(
    rgba,
    sampleW,
    sampleH,
    !isSvg,
    trace
  );
  return determinePaletteAndSequenceFromAnalysis(analysis, k).bands;
}

/**
 * Automatically evaluates color counts 2..8 on the 2D-Gaussian-filtered image
 * and recommends the smallest count that captures all visually distinct regions cleanly.
 */
export function suggestOptimalColorComposition(
  img: HTMLImageElement,
  crop: ImageCropSettings = DEFAULT_CROP_SETTINGS,
  widthMm = 200,
  heightMm = 200,
  isSvg = false,
  trace: TraceSettings = DEFAULT_TRACE_SETTINGS
): {
  suggestedCount: number;
  bands: ColorBand[];
  rationale: string;
} {
  const { sampleW, sampleH } = computeSampleDims(widthMm, heightMm, 128);
  const imageData = drawCroppedImage(img, sampleW, sampleH, crop, !isSvg);
  return suggestCompositionFromRgba(
    imageData.data,
    sampleW,
    sampleH,
    isSvg,
    trace
  );
}

export function extractPaletteFromImage(
  img: HTMLImageElement,
  colorCount: number,
  crop: ImageCropSettings = DEFAULT_CROP_SETTINGS,
  widthMm = 200,
  heightMm = 200,
  isSvg = false,
  trace: TraceSettings = DEFAULT_TRACE_SETTINGS
): ColorBand[] {
  const { sampleW, sampleH } = computeSampleDims(widthMm, heightMm, 128);
  const imageData = drawCroppedImage(img, sampleW, sampleH, crop, !isSvg);
  return extractPaletteFromRgba(
    imageData.data,
    sampleW,
    sampleH,
    colorCount,
    isSvg,
    trace
  );
}

/**
 * Pure worker-safe CIELAB quantization of a cropped RGBA buffer into a band slot grid.
 */
export function quantizeRgbaToSlotGrid(
  rawRgba: Uint8ClampedArray,
  bands: ColorBand[],
  gridW: number,
  gridH: number,
  isSvg: boolean,
  trace: TraceSettings = DEFAULT_TRACE_SETTINGS
): Uint8Array {
  // Apply configured 2D pre-filter on original 2D image BEFORE separating pixels into color layers
  const data = applyPreFilter2D(rawRgba, gridW, gridH, isSvg, trace);

  const total = gridW * gridH;
  const grid = new Uint8Array(total);

  if (bands.length <= 2) {
    const c0 = hexToRgb(bands[0]?.hex ?? '#141519');
    const c1 = hexToRgb(bands[1]?.hex ?? '#F4F4EF');
    const l0 = relativeLuminance(...c0);
    const l1 = relativeLuminance(...c1);
    const mid = (l0 + l1) * 0.5;
    const darkerIsZero = l0 <= l1;

    for (let i = 0; i < total; i++) {
      const p = i * 4;
      const lum = relativeLuminance(data[p], data[p + 1], data[p + 2]);
      if (darkerIsZero) {
        grid[i] = lum >= mid ? 1 : 0;
      } else {
        grid[i] = lum <= mid ? 1 : 0;
      }
    }
    return grid;
  }

  // Precompute CIELAB coordinates for every band once for fast, perceptually accurate quantization
  const paletteLab = bands.map((b) => rgbToLab(...hexToRgb(b.hex)));
  const k = paletteLab.length;

  // Cache 15-bit RGB -> nearest band index so repeated flat-region lookups are O(1)
  const lut = new Int16Array(32768).fill(-1);

  for (let i = 0; i < total; i++) {
    const p = i * 4;
    const r = data[p];
    const g = data[p + 1];
    const b = data[p + 2];

    const lutKey = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);
    let bestIdx = lut[lutKey];
    if (bestIdx === -1) {
      const [L, a, lb] = rgbToLab(r, g, b);
      let bestDist = Infinity;
      bestIdx = 0;
      for (let c = 0; c < k; c++) {
        const [cL, ca, clb] = paletteLab[c];
        const d = labDistSq(L, a, lb, cL, ca, clb);
        if (d < bestDist) {
          bestDist = d;
          bestIdx = c;
        }
      }
      lut[lutKey] = bestIdx;
    }
    grid[i] = bestIdx;
  }

  // Eliminate 1px anti-aliased edge halo artifacts & micro-specks on raster images scaled by trace.detailLevel
  if (!isSvg && k >= 2 && trace.detailLevel < 92) {
    let working = new Uint8Array(grid);
    const passes = trace.detailLevel <= 35 ? 2 : 1;
    const minNbSupport = trace.detailLevel <= 45 ? 2 : 3;
    const maxSelfCluster = trace.detailLevel <= 40 ? 3 : 2;
    const counts = new Int32Array(k);

    for (let pass = 0; pass < passes; pass++) {
      const cleaned = new Uint8Array(working);
      for (let r = 1; r < gridH - 1; r++) {
        for (let c = 1; c < gridW - 1; c++) {
          const idx = r * gridW + c;
          const selfBand = working[idx];
          const up = working[idx - gridW];
          const dn = working[idx + gridW];
          const lt = working[idx - 1];
          const rt = working[idx + 1];

          let sameOrth = 0;
          if (up === selfBand) sameOrth++;
          if (dn === selfBand) sameOrth++;
          if (lt === selfBand) sameOrth++;
          if (rt === selfBand) sameOrth++;

          // Case 1: Isolated 1px fleck
          if (sameOrth === 0) {
            counts.fill(0);
            for (let dr = -1; dr <= 1; dr++) {
              for (let dc = -1; dc <= 1; dc++) {
                if (dr === 0 && dc === 0) continue;
                counts[working[(r + dr) * gridW + (c + dc)]]++;
              }
            }
            let bestNb = selfBand;
            let bestCnt = 0;
            for (let bIdx = 0; bIdx < k; bIdx++) {
              if (bIdx === selfBand) continue;
              if (counts[bIdx] > bestCnt) {
                bestCnt = counts[bIdx];
                bestNb = bIdx;
              }
            }
            if (bestCnt >= minNbSupport) {
              cleaned[idx] = bestNb;
            }
          } else if (
            // Case 2: 1px anti-aliased transition halo sandwiched between two contrasting neighbors
            sameOrth <= 1 &&
            ((up !== selfBand && dn !== selfBand) ||
              (lt !== selfBand && rt !== selfBand))
          ) {
            counts.fill(0);
            for (let dr = -1; dr <= 1; dr++) {
              for (let dc = -1; dc <= 1; dc++) {
                if (dr === 0 && dc === 0) continue;
                counts[working[(r + dr) * gridW + (c + dc)]]++;
              }
            }
            if (counts[selfBand] <= maxSelfCluster) {
              const p = idx * 4;
              const [pL, pa, plb] = rgbToLab(
                data[p],
                data[p + 1],
                data[p + 2]
              );
              let bestNb = selfBand;
              let bestDist = Infinity;
              for (let bIdx = 0; bIdx < k; bIdx++) {
                if (bIdx === selfBand || counts[bIdx] < 2) continue;
                const [cL, ca, clb] = paletteLab[bIdx];
                const d = labDistSq(pL, pa, plb, cL, ca, clb);
                if (d < bestDist) {
                  bestDist = d;
                  bestNb = bIdx;
                }
              }
              if (bestNb !== selfBand) {
                cleaned[idx] = bestNb;
              }
            }
          }
        }
      }
      working = cleaned;
    }
    return working;
  }

  return grid;
}

export function quantizeImageToSlotGrid(
  img: HTMLImageElement,
  bands: ColorBand[],
  gridW: number,
  gridH: number,
  isSvg: boolean,
  crop: ImageCropSettings = DEFAULT_CROP_SETTINGS,
  trace: TraceSettings = DEFAULT_TRACE_SETTINGS
): Uint8Array {
  const imageData = drawCroppedImage(img, gridW, gridH, crop, !isSvg);
  return quantizeRgbaToSlotGrid(
    imageData.data,
    bands,
    gridW,
    gridH,
    isSvg,
    trace
  );
}

/**
 * Analyzes connected components across foreground bands against the physical nozzle width
 * to detect sub-nozzle islands and fragile fine features before slicing.
 */
export function detectMinPrintableFeatures(
  grid: Uint8Array,
  gridW: number,
  gridH: number,
  widthMm: number,
  heightMm: number,
  nozzleSizeMm: number,
  bands: ColorBand[]
): FeatureDiagnostics {
  const total = gridW * gridH;
  const cellW = widthMm / Math.max(1, gridW);
  const cellH = heightMm / Math.max(1, gridH);
  const cellSizeMm = Number(Math.max(cellW, cellH).toFixed(3));
  const cellAreaMm2 = cellW * cellH;
  const minRecommendedFeatureMm = Number((nozzleSizeMm * 1.1).toFixed(2));
  const minAreaThresholdMm2 = nozzleSizeMm * nozzleSizeMm * 1.6;

  const visited = new Uint8Array(total);
  const queue = new Int32Array(total);
  const subNozzleCounts = new Uint32Array(bands.length);
  const isolatedCellCounts = new Uint32Array(bands.length);
  const smallestMm = new Float32Array(bands.length).fill(Infinity);

  for (let startIdx = 0; startIdx < total; startIdx++) {
    if (visited[startIdx]) continue;
    const bandIdx = grid[startIdx];
    visited[startIdx] = 1;
    // Skip solid Band 0 backdrop
    if (bandIdx === 0 || bandIdx >= bands.length) continue;

    let head = 0;
    let tail = 0;
    queue[tail++] = startIdx;

    let minR = gridH;
    let maxR = 0;
    let minC = gridW;
    let maxC = 0;

    while (head < tail) {
      const idx = queue[head++];
      const r = Math.floor(idx / gridW);
      const c = idx - r * gridW;
      if (r < minR) minR = r;
      if (r > maxR) maxR = r;
      if (c < minC) minC = c;
      if (c > maxC) maxC = c;

      if (r > 0) {
        const n = idx - gridW;
        if (!visited[n] && grid[n] === bandIdx) {
          visited[n] = 1;
          queue[tail++] = n;
        }
      }
      if (r + 1 < gridH) {
        const n = idx + gridW;
        if (!visited[n] && grid[n] === bandIdx) {
          visited[n] = 1;
          queue[tail++] = n;
        }
      }
      if (c > 0) {
        const n = idx - 1;
        if (!visited[n] && grid[n] === bandIdx) {
          visited[n] = 1;
          queue[tail++] = n;
        }
      }
      if (c + 1 < gridW) {
        const n = idx + 1;
        if (!visited[n] && grid[n] === bandIdx) {
          visited[n] = 1;
          queue[tail++] = n;
        }
      }
    }

    const spanWMm = (maxC - minC + 1) * cellW;
    const spanHMm = (maxR - minR + 1) * cellH;
    const minSpanMm = Math.min(spanWMm, spanHMm);
    const areaMm2 = tail * cellAreaMm2;

    if (minSpanMm < smallestMm[bandIdx]) {
      smallestMm[bandIdx] = minSpanMm;
    }

    if (minSpanMm < nozzleSizeMm * 1.05 || areaMm2 < minAreaThresholdMm2) {
      subNozzleCounts[bandIdx]++;
      isolatedCellCounts[bandIdx] += tail;
    }
  }

  const bandWarnings: FeatureBandWarning[] = [];
  let totalSubNozzleRegions = 0;
  let totalIsolatedCells = 0;

  for (let i = 1; i < bands.length; i++) {
    if (subNozzleCounts[i] > 0) {
      totalSubNozzleRegions += subNozzleCounts[i];
      totalIsolatedCells += isolatedCellCounts[i];
      bandWarnings.push({
        bandIndex: i,
        bandName: bands[i].name,
        hex: bands[i].hex,
        subNozzleRegions: subNozzleCounts[i],
        isolatedCells: isolatedCellCounts[i],
        smallestFeatureMm: Number(
          (smallestMm[i] === Infinity ? cellSizeMm : smallestMm[i]).toFixed(2)
        ),
      });
    }
  }

  return {
    nozzleSizeMm,
    minRecommendedFeatureMm,
    cellSizeMm,
    totalSubNozzleRegions,
    totalIsolatedCells,
    hasWarnings: totalSubNozzleRegions > 0,
    bandWarnings,
  };
}

/**
 * Replaces connected sub-nozzle specks smaller than the nozzle area threshold
 * with their most frequent adjacent band so islands fuse cleanly without orphan specs.
 */
export function cleanSubNozzleSpecksInGrid(
  grid: Uint8Array,
  gridW: number,
  gridH: number,
  widthMm: number,
  heightMm: number,
  nozzleSizeMm: number,
  bandCount: number
): Uint8Array {
  const total = gridW * gridH;
  const out = new Uint8Array(grid);
  const cellW = widthMm / Math.max(1, gridW);
  const cellH = heightMm / Math.max(1, gridH);
  const minAreaThresholdMm2 = nozzleSizeMm * nozzleSizeMm * 1.6;
  const cellAreaMm2 = cellW * cellH;

  const visited = new Uint8Array(total);
  const queue = new Int32Array(total);
  const nbCounts = new Uint32Array(Math.max(2, bandCount));

  for (let startIdx = 0; startIdx < total; startIdx++) {
    if (visited[startIdx]) continue;
    const bandIdx = out[startIdx];
    visited[startIdx] = 1;
    if (bandIdx === 0) continue;

    let head = 0;
    let tail = 0;
    queue[tail++] = startIdx;

    let minR = gridH;
    let maxR = 0;
    let minC = gridW;
    let maxC = 0;

    while (head < tail) {
      const idx = queue[head++];
      const r = Math.floor(idx / gridW);
      const c = idx - r * gridW;
      if (r < minR) minR = r;
      if (r > maxR) maxR = r;
      if (c < minC) minC = c;
      if (c > maxC) maxC = c;

      const checkNb = (n: number) => {
        if (!visited[n] && out[n] === bandIdx) {
          visited[n] = 1;
          queue[tail++] = n;
        }
      };
      if (r > 0) checkNb(idx - gridW);
      if (r + 1 < gridH) checkNb(idx + gridW);
      if (c > 0) checkNb(idx - 1);
      if (c + 1 < gridW) checkNb(idx + 1);
    }

    const spanWMm = (maxC - minC + 1) * cellW;
    const spanHMm = (maxR - minR + 1) * cellH;
    const minSpanMm = Math.min(spanWMm, spanHMm);
    const areaMm2 = tail * cellAreaMm2;

    if (minSpanMm < nozzleSizeMm * 1.05 || areaMm2 < minAreaThresholdMm2) {
      nbCounts.fill(0);
      for (let i = 0; i < tail; i++) {
        const idx = queue[i];
        const r = Math.floor(idx / gridW);
        const c = idx - r * gridW;
        if (r > 0 && out[idx - gridW] !== bandIdx) nbCounts[out[idx - gridW]]++;
        if (r + 1 < gridH && out[idx + gridW] !== bandIdx)
          nbCounts[out[idx + gridW]]++;
        if (c > 0 && out[idx - 1] !== bandIdx) nbCounts[out[idx - 1]]++;
        if (c + 1 < gridW && out[idx + 1] !== bandIdx)
          nbCounts[out[idx + 1]]++;
      }
      let replacement = 0;
      let bestCnt = -1;
      for (let b = 0; b < nbCounts.length; b++) {
        if (b !== bandIdx && nbCounts[b] > bestCnt) {
          bestCnt = nbCounts[b];
          replacement = b;
        }
      }
      for (let i = 0; i < tail; i++) {
        out[queue[i]] = replacement;
      }
    }
  }

  return out;
}

export function renderQuantizedPreview(
  canvas: HTMLCanvasElement,
  grid: Uint8Array,
  gridW: number,
  gridH: number,
  bands: ColorBand[],
  widthMm: number,
  heightMm: number,
  frameStyle: FrameStyle,
  frameWidthMm: number,
  isolatedBandIndex: number | null = null
): void {
  canvas.width = gridW;
  canvas.height = gridH;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const imgData = ctx.createImageData(gridW, gridH);
  const out = imgData.data;
  const rgbPalette = bands.map((b) => hexToRgb(b.hex));
  const cellW = widthMm / gridW;
  const cellH = heightMm / gridH;
  const showIntegratedBorder = frameStyle === 'base-border';

  for (let row = 0; row < gridH; row++) {
    const yMm = (row + 0.5) * cellH;
    for (let col = 0; col < gridW; col++) {
      const xMm = (col + 0.5) * cellW;
      const idx = row * gridW + col;

      let bandIdx = grid[idx] ?? 0;
      if (
        showIntegratedBorder &&
        (xMm < frameWidthMm ||
          xMm > widthMm - frameWidthMm ||
          yMm < frameWidthMm ||
          yMm > heightMm - frameWidthMm)
      ) {
        bandIdx = 0;
      }

      const [r, g, b] = rgbPalette[bandIdx] ?? [20, 21, 25];
      const p = idx * 4;
      if (isolatedBandIndex !== null && bandIdx !== isolatedBandIndex) {
        // Dim non-selected bands gently against dark background so individual color regions stand out
        out[p] = Math.round(r * 0.16 + 11 * 0.84);
        out[p + 1] = Math.round(g * 0.16 + 13 * 0.84);
        out[p + 2] = Math.round(b * 0.16 + 17 * 0.84);
        out[p + 3] = 255;
      } else {
        out[p] = r;
        out[p + 1] = g;
        out[p + 2] = b;
        out[p + 3] = 255;
      }
    }
  }

  ctx.putImageData(imgData, 0, 0);
}
