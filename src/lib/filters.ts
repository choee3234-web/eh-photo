import {
  computeFramedCrop,
  type PhotoFraming,
  DEFAULT_PHOTO_ADJUSTMENTS,
  type FilterId,
  getFilterConfig,
  type PhotoAdjustments,
} from "./photobooth";

let cachedFilterSupport: boolean | null = null;
let fallbackFilterCanvas: HTMLCanvasElement | null = null;

function getFallbackFilterCanvas(width: number, height: number): HTMLCanvasElement | null {
  if (typeof document === "undefined") return null;
  if (!fallbackFilterCanvas) {
    fallbackFilterCanvas = document.createElement("canvas");
  }
  const w = Math.max(1, Math.round(width));
  const h = Math.max(1, Math.round(height));
  if (fallbackFilterCanvas.width !== w) fallbackFilterCanvas.width = w;
  if (fallbackFilterCanvas.height !== h) fallbackFilterCanvas.height = h;
  return fallbackFilterCanvas;
}

/**
 * Detects real ctx.filter support (some older WebKit/iOS browsers ignore it silently).
 */
export function supportsCanvasFilter(): boolean {
  if (cachedFilterSupport !== null) return cachedFilterSupport;
  if (typeof document === "undefined") return false;

  try {
    const canvas = document.createElement("canvas");
    canvas.width = 4;
    canvas.height = 4;
    const ctx = canvas.getContext("2d");
    if (!ctx || typeof ctx.filter !== "string") {
      cachedFilterSupport = false;
      return false;
    }

    ctx.fillStyle = "rgb(200, 100, 50)";
    ctx.fillRect(0, 0, 4, 4);
    ctx.filter = "grayscale(1)";
    ctx.fillStyle = "rgb(200, 100, 50)";
    ctx.fillRect(0, 0, 4, 4);
    const data = ctx.getImageData(0, 0, 1, 1).data;
    cachedFilterSupport = Math.abs(data[0] - data[1]) < 4 && Math.abs(data[1] - data[2]) < 4;
  } catch {
    cachedFilterSupport = false;
  }

  return cachedFilterSupport;
}

function clampByte(value: number): number {
  if (value < 0) return 0;
  if (value > 255) return 255;
  return value;
}

function buildAdjustmentsCssFilter(adj?: PhotoAdjustments): string {
  if (!adj) return "";
  const parts: string[] = [];
  if (adj.brightness !== 0) {
    parts.push(`brightness(${(1 + adj.brightness / 100).toFixed(2)})`);
  }
  if (adj.contrast !== 0) {
    parts.push(`contrast(${(1 + adj.contrast / 100).toFixed(2)})`);
  }
  if (adj.saturate !== 0) {
    parts.push(`saturate(${(1 + adj.saturate / 100).toFixed(2)})`);
  }
  if (adj.warmth > 0) {
    parts.push(`sepia(${((adj.warmth / 100) * 0.45).toFixed(2)})`);
  } else if (adj.warmth < 0) {
    parts.push(`hue-rotate(${((adj.warmth / 50) * 10).toFixed(1)}deg)`);
  }
  return parts.join(" ");
}

function hasAdjustments(adj?: PhotoAdjustments): boolean {
  if (!adj) return false;
  return (
    adj.brightness !== 0 ||
    adj.contrast !== 0 ||
    adj.saturate !== 0 ||
    adj.warmth !== 0
  );
}
function buildMonochromeCssFilter(filterCss: string, intensity: number): string {
  const t = Math.max(0, Math.min(100, intensity)) / 100;
  if (t <= 0) return filterCss;
  const bw = `grayscale(${t.toFixed(2)}) contrast(${(1 + 0.12 * t).toFixed(2)}) brightness(${(1 + 0.1 * t).toFixed(2)})`;
  return filterCss !== "none" && t < 1 ? `${filterCss} ${bw}` : bw;
}

/**
 * Pixel-level fallback for browsers where CanvasRenderingContext2D.filter is unavailable.
 */
function applyPixelFilterFallback(
  ctx: CanvasRenderingContext2D,
  dx: number,
  dy: number,
  dw: number,
  dh: number,
  filterId: FilterId,
  monochrome: boolean,
  monochromeIntensity: number,
  adjustments: PhotoAdjustments
): void {
  const t = monochrome ? Math.max(0, Math.min(100, monochromeIntensity)) / 100 : 0;
  if (filterId === "original" && t <= 0 && !hasAdjustments(adjustments)) return;

  const rx = Math.max(0, Math.round(dx));
  const ry = Math.max(0, Math.round(dy));
  const rw = Math.round(dw);
  const rh = Math.round(dh);
  if (rw <= 0 || rh <= 0) return;

  const imageData = ctx.getImageData(rx, ry, rw, rh);
  const d = imageData.data;

  for (let i = 0; i < d.length; i += 4) {
    let r = d[i];
    let g = d[i + 1];
    let b = d[i + 2];

    if (filterId === "warm" && (!monochrome || t < 1)) {
      const sr = 0.393 * r + 0.769 * g + 0.189 * b;
      const sg = 0.349 * r + 0.686 * g + 0.168 * b;
      const sb = 0.272 * r + 0.534 * g + 0.131 * b;
      r = r * 0.72 + sr * 0.28;
      g = g * 0.72 + sg * 0.28;
      b = b * 0.72 + sb * 0.28;
      const avg = 0.299 * r + 0.587 * g + 0.114 * b;
      r = (avg + (r - avg) * 1.18) * 1.04;
      g = (avg + (g - avg) * 1.18) * 1.04;
      b = (avg + (b - avg) * 1.18) * 1.04;
      r = (r - 128) * 1.06 + 128;
      g = (g - 128) * 1.06 + 128;
      b = (b - 128) * 1.06 + 128;
    } else if (filterId === "cool" && (!monochrome || t < 1)) {
      r *= 0.96;
      g *= 1.03;
      b *= 1.12;
      r = (r - 128) * 1.08 + 128;
      g = (g - 128) * 1.08 + 128;
      b = (b - 128) * 1.08 + 128;
    } else if (filterId === "film" && (!monochrome || t < 1)) {
      // Y2K high-exposure direct flash: lifted highlights, deep blacks, slightly desaturated cool-neutral skin
      r *= 1.22;
      g *= 1.21;
      b *= 1.24;
      const avg = 0.299 * r + 0.587 * g + 0.114 * b;
      r = avg + (r - avg) * 0.82;
      g = avg + (g - avg) * 0.82;
      b = avg + (b - avg) * 0.82;
      r = (r - 128) * 1.24 + 128;
      g = (g - 128) * 1.24 + 128;
      b = (b - 128) * 1.24 + 128;
    }

    if (t > 0) {
      const gray = 0.299 * r + 0.587 * g + 0.114 * b;
      const bright = gray * (1 + 0.1 * t);
      const contrasted = (bright - 128) * (1 + 0.12 * t) + 128;
      r = r * (1 - t) + contrasted * t;
      g = g * (1 - t) + contrasted * t;
      b = b * (1 - t) + contrasted * t;
    }

    if (hasAdjustments(adjustments)) {
      const bMul = 1 + adjustments.brightness / 100;
      const cMul = 1 + adjustments.contrast / 100;
      const sMul = 1 + adjustments.saturate / 100;
      r *= bMul;
      g *= bMul;
      b *= bMul;
      const avg = 0.299 * r + 0.587 * g + 0.114 * b;
      r = avg + (r - avg) * sMul;
      g = avg + (g - avg) * sMul;
      b = avg + (b - avg) * sMul;
      r = (r - 128) * cMul + 128;
      g = (g - 128) * cMul + 128;
      b = (b - 128) * cMul + 128;
      if (adjustments.warmth !== 0) {
        const w = adjustments.warmth / 100;
        r += w * 28;
        b -= w * 28;
      }
    }

    d[i] = clampByte(r);
    d[i + 1] = clampByte(g);
    d[i + 2] = clampByte(b);
  }

  ctx.putImageData(imageData, rx, ry);
}

/**
 * Shared finishing overlay drawn identically in both live preview canvas and final composite PNG.
 */
function drawFilterOverlay(
  ctx: CanvasRenderingContext2D,
  dx: number,
  dy: number,
  dw: number,
  dh: number,
  filterId: FilterId,
  monochrome: boolean,
  monochromeIntensity: number,
  radius: number = 0
): void {
  const t = monochrome ? Math.max(0, Math.min(100, monochromeIntensity)) / 100 : 0;
  if (filterId === "original" && t <= 0) return;

  ctx.save();
  ctx.beginPath();
  if (radius > 0) {
    ctx.roundRect(dx, dy, dw, dh, radius);
  } else {
    ctx.rect(dx, dy, dw, dh);
  }
  ctx.clip();

  if (t > 0) {
    const cx = dx + dw / 2;
    const cy = dy + dh / 2;
    const radius = Math.max(dw, dh) * 0.72;
    const vignette = ctx.createRadialGradient(cx, cy, radius * 0.35, cx, cy, radius);
    vignette.addColorStop(0, "rgba(0,0,0,0)");
    vignette.addColorStop(1, `rgba(0,0,0,${(0.08 * t).toFixed(2)})`);
    ctx.fillStyle = vignette;
    ctx.fillRect(dx, dy, dw, dh);
  } else if (filterId === "warm") {
    ctx.fillStyle = "rgba(255, 196, 128, 0.08)";
    ctx.fillRect(dx, dy, dw, dh);
    const cx = dx + dw / 2;
    const cy = dy + dh / 2;
    const radius = Math.max(dw, dh) * 0.75;
    const vignette = ctx.createRadialGradient(cx, cy, radius * 0.32, cx, cy, radius);
    vignette.addColorStop(0, "rgba(255, 224, 178, 0.04)");
    vignette.addColorStop(1, "rgba(62, 34, 12, 0.14)");
    ctx.fillStyle = vignette;
    ctx.fillRect(dx, dy, dw, dh);
  } else if (filterId === "cool") {
    ctx.fillStyle = "rgba(170, 212, 255, 0.10)";
    ctx.fillRect(dx, dy, dw, dh);
    const cx = dx + dw / 2;
    const cy = dy + dh / 2;
    const radius = Math.max(dw, dh) * 0.76;
    const vignette = ctx.createRadialGradient(cx, cy, radius * 0.36, cx, cy, radius);
    vignette.addColorStop(0, "rgba(235, 246, 255, 0.05)");
    vignette.addColorStop(1, "rgba(16, 36, 62, 0.12)");
    ctx.fillStyle = vignette;
    ctx.fillRect(dx, dy, dw, dh);
  } else if (filterId === "film") {
    // Y2K direct-flash bloom in center + dark falloff at corners + subtle analog dust specks
    const cx = dx + dw / 2;
    const cy = dy + dh * 0.46;
    const radius = Math.max(dw, dh) * 0.72;
    const flashGrad = ctx.createRadialGradient(cx, cy, radius * 0.08, cx, cy, radius);
    flashGrad.addColorStop(0, "rgba(255, 252, 255, 0.16)");
    flashGrad.addColorStop(0.52, "rgba(255, 250, 255, 0.02)");
    flashGrad.addColorStop(1, "rgba(12, 12, 20, 0.34)");
    ctx.fillStyle = flashGrad;
    ctx.fillRect(dx, dy, dw, dh);

    // Subtle deterministic analog film dust specks
    ctx.fillStyle = "rgba(255, 255, 255, 0.28)";
    const specks: [number, number, number][] = [
      [0.14, 0.22, 0.003],
      [0.82, 0.18, 0.0025],
      [0.24, 0.76, 0.0022],
      [0.74, 0.68, 0.0028],
      [0.48, 0.14, 0.002],
      [0.9, 0.52, 0.0024],
    ];
    const minDim = Math.min(dw, dh);
    for (const [rx, ry, rr] of specks) {
      ctx.beginPath();
      ctx.arc(dx + dw * rx, dy + dh * ry, Math.max(0.8, minDim * rr), 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.restore();
}

export interface DrawFilteredOptions {
  dx: number;
  dy: number;
  dw: number;
  dh: number;
  filterId: FilterId;
  monochrome?: boolean;
  monochromeIntensity?: number;
  adjustments?: PhotoAdjustments;
  mirrored?: boolean;
  sourceWidth: number;
  sourceHeight: number;
  /** Optional rounded corner radius */
  radius?: number;
  /** Optional per-cut framing (zoom + pan) */
  framing?: PhotoFraming | null;
}

/**
 * Draws a video/image/canvas source with object-cover cropping, optional mirroring,
 * and identical Canvas filter rendering for both live preview and high-res PNG output.
 */
export function drawFilteredMedia(
  ctx: CanvasRenderingContext2D,
  source: CanvasImageSource,
  options: DrawFilteredOptions
): void {
  const {
    dx,
    dy,
    dw,
    dh,
    filterId,
    monochrome = false,
    monochromeIntensity = 100,
    adjustments = DEFAULT_PHOTO_ADJUSTMENTS,
    mirrored = false,
    sourceWidth,
    sourceHeight,
    radius = 0,
    framing = null,
  } = options;

  if (sourceWidth <= 0 || sourceHeight <= 0 || dw <= 0 || dh <= 0) return;

  const crop = computeFramedCrop(sourceWidth, sourceHeight, dw / dh, framing);
  const filter = getFilterConfig(filterId);
  const baseFilter = monochrome
    ? buildMonochromeCssFilter(filter.cssFilter, monochromeIntensity)
    : filter.cssFilter;
  const adjFilter = buildAdjustmentsCssFilter(adjustments);
  const activeCssFilter = [baseFilter !== "none" ? baseFilter : "", adjFilter]
    .filter(Boolean)
    .join(" ") || "none";
  const canUseFilter = supportsCanvasFilter();
  const needsPixelFallback =
    !canUseFilter &&
    (filterId !== "original" || (monochrome && monochromeIntensity > 0) || hasAdjustments(adjustments));

  let filteredOffscreen: HTMLCanvasElement | null = null;
  if (needsPixelFallback) {
    const offscreen = getFallbackFilterCanvas(dw, dh);
    const octx = offscreen?.getContext("2d", { willReadFrequently: true });
    if (offscreen && octx) {
      octx.clearRect(0, 0, offscreen.width, offscreen.height);
      octx.imageSmoothingEnabled = true;
      octx.imageSmoothingQuality = "high";
      octx.drawImage(source, crop.sx, crop.sy, crop.sw, crop.sh, 0, 0, offscreen.width, offscreen.height);
      applyPixelFilterFallback(
        octx,
        0,
        0,
        offscreen.width,
        offscreen.height,
        filterId,
        monochrome,
        monochromeIntensity,
        adjustments
      );
      filteredOffscreen = offscreen;
    }
  }

  ctx.save();
  // High-quality resampling when scaling the source into the output slot
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";

  if (radius > 0) {
    ctx.beginPath();
    ctx.roundRect(dx, dy, dw, dh, radius);
    ctx.clip();
  }

  if (mirrored) {
    ctx.translate(dx + dw, dy);
    ctx.scale(-1, 1);
  } else {
    ctx.translate(dx, dy);
  }

  if (filteredOffscreen) {
    ctx.filter = "none";
    ctx.drawImage(filteredOffscreen, 0, 0, filteredOffscreen.width, filteredOffscreen.height, 0, 0, dw, dh);
  } else {
    if (canUseFilter && activeCssFilter !== "none") {
      ctx.filter = activeCssFilter;
    } else {
      ctx.filter = "none";
    }
    ctx.drawImage(source, crop.sx, crop.sy, crop.sw, crop.sh, 0, 0, dw, dh);
    ctx.filter = "none";
  }
  ctx.restore();

  drawFilterOverlay(ctx, dx, dy, dw, dh, filterId, monochrome, monochromeIntensity, radius);
}
