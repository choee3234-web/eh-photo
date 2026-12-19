import { computeCoverCrop, type FilterId, getFilterConfig } from "./photobooth";

let cachedFilterSupport: boolean | null = null;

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
    // Grayscale converts unequal RGB into near-equal RGB channels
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

/**
 * Pixel-level fallback for browsers where CanvasRenderingContext2D.filter is unavailable.
 */
function applyPixelFilterFallback(
  ctx: CanvasRenderingContext2D,
  dx: number,
  dy: number,
  dw: number,
  dh: number,
  filterId: FilterId
): void {
  if (filterId === "original") return;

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

    if (filterId === "bw") {
      const gray = 0.299 * r + 0.587 * g + 0.114 * b;
      const bright = gray * 1.04;
      const contrasted = (bright - 128) * 1.38 + 128;
      r = contrasted;
      g = contrasted;
      b = contrasted;
    } else if (filterId === "warm") {
      // Soft sepia blend (0.28)
      const sr = 0.393 * r + 0.769 * g + 0.189 * b;
      const sg = 0.349 * r + 0.686 * g + 0.168 * b;
      const sb = 0.272 * r + 0.534 * g + 0.131 * b;
      r = r * 0.72 + sr * 0.28;
      g = g * 0.72 + sg * 0.28;
      b = b * 0.72 + sb * 0.28;
      // Slight saturate(1.16) + brightness(1.03) + contrast(1.06)
      const avg = 0.299 * r + 0.587 * g + 0.114 * b;
      r = (avg + (r - avg) * 1.16) * 1.03;
      g = (avg + (g - avg) * 1.16) * 1.03;
      b = (avg + (b - avg) * 1.16) * 1.03;
      r = (r - 128) * 1.06 + 128;
      g = (g - 128) * 1.06 + 128;
      b = (b - 128) * 1.06 + 128;
    } else if (filterId === "bright") {
      r *= 1.12;
      g *= 1.12;
      b *= 1.12;
      r = (r - 128) * 0.95 + 128;
      g = (g - 128) * 0.95 + 128;
      b = (b - 128) * 0.95 + 128;
      const avg = 0.299 * r + 0.587 * g + 0.114 * b;
      r = avg + (r - avg) * 1.08;
      g = avg + (g - avg) * 1.08;
      b = avg + (b - avg) * 1.08;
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
  filterId: FilterId
): void {
  if (filterId === "original") return;

  ctx.save();
  ctx.beginPath();
  ctx.rect(dx, dy, dw, dh);
  ctx.clip();

  if (filterId === "bw") {
    const cx = dx + dw / 2;
    const cy = dy + dh / 2;
    const radius = Math.max(dw, dh) * 0.72;
    const vignette = ctx.createRadialGradient(cx, cy, radius * 0.35, cx, cy, radius);
    vignette.addColorStop(0, "rgba(0,0,0,0)");
    vignette.addColorStop(1, "rgba(0,0,0,0.22)");
    ctx.fillStyle = vignette;
    ctx.fillRect(dx, dy, dw, dh);
  } else if (filterId === "warm") {
    // Subtle warm film tint
    ctx.fillStyle = "rgba(255, 198, 130, 0.08)";
    ctx.fillRect(dx, dy, dw, dh);
    // Soft analog vignette
    const cx = dx + dw / 2;
    const cy = dy + dh / 2;
    const radius = Math.max(dw, dh) * 0.75;
    const vignette = ctx.createRadialGradient(cx, cy, radius * 0.32, cx, cy, radius);
    vignette.addColorStop(0, "rgba(255, 224, 178, 0.05)");
    vignette.addColorStop(1, "rgba(62, 34, 12, 0.16)");
    ctx.fillStyle = vignette;
    ctx.fillRect(dx, dy, dw, dh);
  } else if (filterId === "bright") {
    // Subtle pearl-pink bright wash ("뽀샤시" tone)
    ctx.fillStyle = "rgba(255, 240, 246, 0.12)";
    ctx.fillRect(dx, dy, dw, dh);
    const cx = dx + dw / 2;
    const cy = dy + dh / 2;
    const radius = Math.max(dw, dh) * 0.78;
    const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius);
    glow.addColorStop(0, "rgba(255, 255, 255, 0.10)");
    glow.addColorStop(1, "rgba(255, 238, 244, 0.04)");
    ctx.fillStyle = glow;
    ctx.fillRect(dx, dy, dw, dh);
  }

  ctx.restore();
}

export interface DrawFilteredOptions {
  dx: number;
  dy: number;
  dw: number;
  dh: number;
  filterId: FilterId;
  mirrored?: boolean;
  sourceWidth: number;
  sourceHeight: number;
  /** Optional rounded corner radius */
  radius?: number;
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
  const { dx, dy, dw, dh, filterId, mirrored = false, sourceWidth, sourceHeight, radius = 0 } =
    options;

  if (sourceWidth <= 0 || sourceHeight <= 0 || dw <= 0 || dh <= 0) return;

  const crop = computeCoverCrop(sourceWidth, sourceHeight, dw / dh);
  const filter = getFilterConfig(filterId);
  const canUseFilter = supportsCanvasFilter();

  ctx.save();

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

  if (canUseFilter && filter.cssFilter !== "none") {
    ctx.filter = filter.cssFilter;
  } else {
    ctx.filter = "none";
  }

  ctx.drawImage(source, crop.sx, crop.sy, crop.sw, crop.sh, 0, 0, dw, dh);
  ctx.filter = "none";
  ctx.restore();

  if (!canUseFilter && filterId !== "original") {
    applyPixelFilterFallback(ctx, dx, dy, dw, dh, filterId);
  }

  drawFilterOverlay(ctx, dx, dy, dw, dh, filterId);
}
