import { drawFilteredMedia } from "./filters";
import {
  type BackdropId,
  BRAND_LOGO_URL,
  type CaptionColorId,
  type CaptionFontId,
  type CapturedPhoto,
  type DesignFrameId,
  type FilterId,
  type FrameColorId,
  getBackdropConfig,
  getCaptionColor,
  getCaptionFont,
  getDesignFrame,
  getFrameColor,
  type LayoutType,
  type PhotoAdjustments,
} from "./photobooth";

export interface NormalizedPoint {
  x: number;
  y: number;
}

export interface CompositeRenderOptions {
  photos: (CapturedPhoto | null)[];
  layout: LayoutType;
  frameColorId: FrameColorId;
  /** When set, uses the selected default or custom studio backdrop image as the frame background */
  frameBackdropId?: BackdropId | null;
  customBackdropUrl?: string | null;
  /** Optional procedural design frame (35mm film strip, contact sheet, polaroid collage) */
  designFrameId?: DesignFrameId | null;
  /** Result-level filter override (Original / Warm / Cool) */
  filterId?: FilterId;
  /** Result-level monochrome toggle (locks color photos to their own captured filterId) */
  monochrome?: boolean;
  /** Monochrome intensity 0..100 (default 100) */
  monochromeIntensity?: number;
  adjustments?: PhotoAdjustments;
  caption: string;
  captionFontId?: CaptionFontId;
  captionColorId?: CaptionColorId;
  customCaptionColor?: string | null;
  dateText: string;
  showDate: boolean;
  showLogo?: boolean;
  logoColorId?: CaptionColorId;
  customLogoColor?: string | null;
  /**
   * Output pixel scale relative to the base composite size (default 1 = full resolution).
   * Only lowered by the export fallback when a device cannot allocate the full canvas.
   */
  outputScale?: number;
  /** Optional normalized (0..1) free position for caption */
  captionPosition?: NormalizedPoint | null;
  /** Optional normalized (0..1) free position for date */
  datePosition?: NormalizedPoint | null;
}

export interface SlotRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface CompositeDimensions {
  width: number;
  height: number;
  paddingX: number;
  paddingTop: number;
  footerHeight: number;
  gap: number;
  slotWidth: number;
  slotHeight: number;
  cols: number;
  rows: number;
  cutCount: number;
  slotRadius: number;
}

export function getCompositeDimensions(layout: LayoutType): CompositeDimensions {
  if (layout === "strip") {
    const width = 1200;
    const height = 3600;
    const paddingX = 68;
    const paddingTop = 72;
    const gap = 40;
    const footerHeight = 312;
    const slotWidth = width - paddingX * 2;
    const slotHeight = Math.floor((height - paddingTop - footerHeight - gap * 3) / 4);

    return {
      width,
      height,
      paddingX,
      paddingTop,
      footerHeight,
      gap,
      slotWidth,
      slotHeight,
      cols: 1,
      rows: 4,
      cutCount: 4,
      slotRadius: 0,
    };
  }

  if (layout === "rows3") {
    const width = 1800;
    const height = 2700;
    const paddingX = 76;
    const paddingTop = 210;
    const gap = 36;
    const footerHeight = 210;
    const slotWidth = width - paddingX * 2;
    const slotHeight = Math.floor((height - paddingTop - footerHeight - gap * 2) / 3);

    return {
      width,
      height,
      paddingX,
      paddingTop,
      footerHeight,
      gap,
      slotWidth,
      slotHeight,
      cols: 1,
      rows: 3,
      cutCount: 3,
      slotRadius: 0,
    };
  }

  if (layout === "diagonal2") {
    const width = 1800;
    const height = 2700;
    const paddingX = 88;
    const paddingTop = 96;
    const gap = 48;
    const footerHeight = 96;
    const slotWidth = Math.floor((width - paddingX * 2 - gap) / 2);
    const slotHeight = Math.floor((height - paddingTop - footerHeight - gap) / 2);

    return {
      width,
      height,
      paddingX,
      paddingTop,
      footerHeight,
      gap,
      slotWidth,
      slotHeight,
      cols: 2,
      rows: 2,
      cutCount: 2,
      slotRadius: 0,
    };
  }

  if (layout === "hero3") {
    const width = 1800;
    const height = 2700;
    const paddingX = 76;
    const paddingTop = 210;
    const gap = 32;
    const footerHeight = 210;
    const heroWidth = width - paddingX * 2;
    const subWidth = Math.floor((heroWidth - gap * 2) / 3);
    const subHeight = 580;
    const heroHeight = height - paddingTop - footerHeight - gap - subHeight;

    return {
      width,
      height,
      paddingX,
      paddingTop,
      footerHeight,
      gap,
      slotWidth: subWidth,
      slotHeight: heroHeight,
      cols: 3,
      rows: 2,
      cutCount: 4,
      slotRadius: 0,
    };
  }

  if (layout === "grid3x3") {
    const width = 1800;
    const height = 2700;
    const paddingX = 72;
    const paddingTop = 77;
    const gap = 28;
    const footerHeight = 230;
    const slotWidth = Math.floor((width - paddingX * 2 - gap * 2) / 3);
    const slotHeight = Math.floor((height - paddingTop - footerHeight - gap * 2) / 3);

    return {
      width,
      height,
      paddingX,
      paddingTop,
      footerHeight,
      gap,
      slotWidth,
      slotHeight,
      cols: 3,
      rows: 3,
      cutCount: 9,
      slotRadius: 0,
    };
  }

  // 2x2 grid layout (1800x2700)
  const width = 1800;
  const height = 2700;
  const paddingX = 76;
  const paddingTop = 76;
  const gap = 36;
  const footerHeight = 260;
  const slotWidth = Math.floor((width - paddingX * 2 - gap) / 2);
  const slotHeight = Math.floor((height - paddingTop - footerHeight - gap) / 2);

  return {
    width,
    height,
    paddingX,
    paddingTop,
    footerHeight,
    gap,
    slotWidth,
    slotHeight,
    cols: 2,
    rows: 2,
    cutCount: 4,
    slotRadius: 12,
  };
}

export function getSlotRects(layout: LayoutType, dims: CompositeDimensions): SlotRect[] {
  if (layout === "diagonal2") {
    return [
      {
        x: dims.paddingX,
        y: dims.paddingTop,
        w: dims.slotWidth,
        h: dims.slotHeight,
      },
      {
        x: dims.paddingX + dims.slotWidth + dims.gap,
        y: dims.paddingTop + dims.slotHeight + dims.gap,
        w: dims.slotWidth,
        h: dims.slotHeight,
      },
    ];
  }

  if (layout === "hero3") {
    const heroW = dims.width - dims.paddingX * 2;
    const heroH = dims.slotHeight;
    const subW = Math.floor((heroW - dims.gap * 2) / 3);
    const subH = dims.height - dims.paddingTop - heroH - dims.gap - dims.footerHeight;
    const subY = dims.paddingTop + heroH + dims.gap;
    return [
      { x: dims.paddingX, y: dims.paddingTop, w: heroW, h: heroH },
      { x: dims.paddingX, y: subY, w: subW, h: subH },
      { x: dims.paddingX + subW + dims.gap, y: subY, w: subW, h: subH },
      { x: dims.paddingX + (subW + dims.gap) * 2, y: subY, w: subW, h: subH },
    ];
  }

  return Array.from({ length: dims.cutCount }, (_, idx) => {
    const col = idx % dims.cols;
    const row = Math.floor(idx / dims.cols);
    return {
      x: dims.paddingX + col * (dims.slotWidth + dims.gap),
      y: dims.paddingTop + row * (dims.slotHeight + dims.gap),
      w: dims.slotWidth,
      h: dims.slotHeight,
    };
  });
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("이미지를 불러올 수 없습니다."));
    img.src = src;
  });
}

function isLightColor(hex: string): boolean {
  const clean = hex.replace("#", "");
  if (clean.length !== 6) return true;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return 0.299 * r + 0.587 * g + 0.114 * b > 140;
}

function drawLegibleText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  color: string,
  maxWidth?: number
): void {
  const light = isLightColor(color);
  ctx.save();
  ctx.shadowColor = light ? "rgba(0, 0, 0, 0.72)" : "rgba(255, 255, 255, 0.72)";
  ctx.shadowBlur = light ? 10 : 8;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = light ? 2 : 1;

  ctx.strokeStyle = light ? "rgba(0, 0, 0, 0.36)" : "rgba(255, 255, 255, 0.45)";
  ctx.lineWidth = light ? 3 : 2.5;
  ctx.lineJoin = "round";
  if (maxWidth !== undefined) {
    ctx.strokeText(text, x, y, maxWidth);
  } else {
    ctx.strokeText(text, x, y);
  }

  ctx.fillStyle = color;
  if (maxWidth !== undefined) {
    ctx.fillText(text, x, y, maxWidth);
  } else {
    ctx.fillText(text, x, y);
  }
  ctx.restore();
}

function createTintedLogoCanvas(
  logoImg: HTMLImageElement,
  color: string,
  width: number,
  height: number
): HTMLCanvasElement {
  const offscreen = document.createElement("canvas");
  offscreen.width = width;
  offscreen.height = height;
  const octx = offscreen.getContext("2d");
  if (!octx) return offscreen;

  octx.imageSmoothingEnabled = true;
  octx.imageSmoothingQuality = "high";
  octx.drawImage(logoImg, 0, 0, width, height);
  octx.globalCompositeOperation = "source-in";
  octx.fillStyle = color;
  octx.fillRect(0, 0, width, height);
  return offscreen;
}

export function getDefaultTextPositions(
  layout: LayoutType,
  dims: CompositeDimensions,
  hasCaption: boolean,
  hasDate: boolean
): { captionPos: NormalizedPoint; datePos: NormalizedPoint } {
  if (layout === "diagonal2") {
    const cx = (dims.paddingX + dims.slotWidth + dims.gap + dims.slotWidth / 2) / dims.width;
    const topY = dims.paddingTop;
    const h = dims.slotHeight;
    if (hasCaption && hasDate) {
      return {
        captionPos: { x: cx, y: (topY + h * 0.44) / dims.height },
        datePos: { x: cx, y: (topY + h * 0.58) / dims.height },
      };
    }
    const singleY = (topY + h * 0.52) / dims.height;
    return {
      captionPos: { x: cx, y: singleY },
      datePos: { x: cx, y: singleY },
    };
  }

  const footerTop = dims.height - dims.footerHeight;
  const cx = 0.5;
  if (hasCaption && hasDate) {
    return {
      captionPos: { x: cx, y: (footerTop + dims.footerHeight * 0.38) / dims.height },
      datePos: { x: cx, y: (footerTop + dims.footerHeight * 0.72) / dims.height },
    };
  }
  const singleY = (footerTop + dims.footerHeight * 0.52) / dims.height;
  return {
    captionPos: { x: cx, y: singleY },
    datePos: { x: cx, y: singleY },
  };
}

/**
 * Renders the full high-resolution photo booth frame onto the given canvas.
 */
export async function renderCompositeToCanvas(
  canvas: HTMLCanvasElement,
  options: CompositeRenderOptions
): Promise<void> {
  const {
    photos,
    layout,
    frameColorId,
    frameBackdropId = null,
    customBackdropUrl = null,
    designFrameId = null,
    filterId,
    monochrome = false,
    monochromeIntensity = 100,
    adjustments,
    caption,
    captionFontId = "sans",
    captionColorId = "auto",
    customCaptionColor: customCaptionColorProp = null,
    dateText,
    showDate,
    showLogo = true,
    logoColorId = "auto",
    customLogoColor: customLogoColorProp = null,
    captionPosition = null,
    datePosition = null,
    outputScale = 1,
  } = options;
  const dims = getCompositeDimensions(layout);
  const color = getFrameColor(frameColorId);
  const designFrame = designFrameId ? getDesignFrame(designFrameId) : null;
  const backdrop =
    !designFrame && frameBackdropId
      ? getBackdropConfig(frameBackdropId, customBackdropUrl)
      : null;

  canvas.width = Math.round(dims.width * outputScale);
  canvas.height = Math.round(dims.height * outputScale);

  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Canvas 2D 컨텍스트를 생성할 수 없습니다.");
  }
  // All drawing below uses base (full-resolution) coordinates; scale only if a fallback is active
  if (outputScale !== 1) ctx.scale(outputScale, outputScale);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";

  let textColor = color.text;
  let subTextColor = color.subText;
  let borderColor = color.border;
  let slotEmptyColor = color.slotEmpty;

  if (designFrame) {
    textColor = designFrame.text;
    subTextColor = designFrame.subText;
    borderColor = designFrame.border;
    slotEmptyColor = designFrame.slotEmpty;
    ctx.fillStyle = designFrame.background;
    ctx.fillRect(0, 0, dims.width, dims.height);
  } else if (backdrop) {
    textColor = backdrop.frameText;
    subTextColor = backdrop.frameSubText;
    borderColor = backdrop.frameBorder;
    slotEmptyColor = backdrop.slotEmpty;

    try {
      const bgImg = await loadImage(backdrop.imageUrl);
      drawFilteredMedia(ctx, bgImg, {
        dx: 0,
        dy: 0,
        dw: dims.width,
        dh: dims.height,
        filterId: "original",
        mirrored: false,
        sourceWidth: bgImg.naturalWidth || bgImg.width,
        sourceHeight: bgImg.naturalHeight || bgImg.height,
      });
      ctx.fillStyle = backdrop.frameScrim;
      ctx.fillRect(0, 0, dims.width, dims.height);
    } catch {
      ctx.fillStyle = color.background;
      ctx.fillRect(0, 0, dims.width, dims.height);
      textColor = color.text;
      subTextColor = color.subText;
      borderColor = color.border;
      slotEmptyColor = color.slotEmpty;
    }
  } else {
    ctx.fillStyle = color.background;
    ctx.fillRect(0, 0, dims.width, dims.height);
  }

  // Subtle inner hairline border
  ctx.strokeStyle = borderColor;
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, dims.width - 4, dims.height - 4);

  // Preload all available raw photos in parallel
  const slotIndices = Array.from({ length: dims.cutCount }, (_, idx) => idx);
  const loadedImages = await Promise.all(
    slotIndices.map(async (idx) => {
      const photo = photos[idx];
      if (!photo?.rawDataUrl) return null;
      try {
        return await loadImage(photo.rawDataUrl);
      } catch {
        return null;
      }
    })
  );

  // Classic thick-bottom Polaroid/Instax styles per cut (uniform bottom margin, varied subtle tilt/scale)
  const polaroidVariants: { angleDeg: number; scale: number; thickSide: "bottom" | "right" | "left" }[] = [
    { angleDeg: -2.8, scale: 0.94, thickSide: "bottom" },
    { angleDeg: 2.3, scale: 0.97, thickSide: "bottom" },
    { angleDeg: -1.6, scale: 0.91, thickSide: "bottom" },
    { angleDeg: 3.1, scale: 0.96, thickSide: "bottom" },
    { angleDeg: -2.2, scale: 0.93, thickSide: "bottom" },
    { angleDeg: 1.9, scale: 0.97, thickSide: "bottom" },
    { angleDeg: -3.0, scale: 0.92, thickSide: "bottom" },
    { angleDeg: 2.5, scale: 0.95, thickSide: "bottom" },
    { angleDeg: -1.4, scale: 0.96, thickSide: "bottom" },
  ];

  // Tight overlapping Polaroid collage variants matching reference #3
  const collageVariants: { angleDeg: number; scale: number; shiftX: number; shiftY: number }[] = [
    { angleDeg: -1.6, scale: 1.04, shiftX: -4, shiftY: -2 },
    { angleDeg: 1.2, scale: 1.05, shiftX: 3, shiftY: 2 },
    { angleDeg: -1.1, scale: 1.04, shiftX: 2, shiftY: -3 },
    { angleDeg: 1.7, scale: 1.05, shiftX: -3, shiftY: 3 },
    { angleDeg: -1.3, scale: 1.04, shiftX: 4, shiftY: -2 },
    { angleDeg: 1.0, scale: 1.05, shiftX: -2, shiftY: 2 },
    { angleDeg: -1.5, scale: 1.04, shiftX: 3, shiftY: -1 },
    { angleDeg: 1.4, scale: 1.04, shiftX: -3, shiftY: 2 },
    { angleDeg: -0.9, scale: 1.05, shiftX: 2, shiftY: -2 },
  ];

  // Draw each slot
  const slotRects = getSlotRects(layout, dims);
  const drawOrder =
    designFrameId === "polaroid-collage"
      ? // Draw center/bottom layers naturally so overlapping edges cast crisp depth shadows
        slotRects.map((_, i) => i)
      : slotRects.map((_, i) => i);

  for (const idx of drawOrder) {
    const { x, y, w, h } = slotRects[idx];
    const img = loadedImages[idx];
    const photo = photos[idx];

    if (img) {
      if (designFrameId === "polaroid-collage") {
        const v = collageVariants[idx % collageVariants.length];
        const cardW = w * v.scale;
        const cardH = h * v.scale;
        const sidePad = Math.round(Math.min(cardW, cardH) * 0.048);
        const topPad = Math.round(Math.min(cardW, cardH) * 0.046);
        const botPad = Math.round(Math.min(cardW, cardH) * 0.095);

        ctx.save();
        ctx.translate(x + w / 2 + v.shiftX, y + h / 2 + v.shiftY);
        ctx.rotate((v.angleDeg * Math.PI) / 180);

        // Soft paper card shadow
        ctx.shadowColor = "rgba(0, 0, 0, 0.28)";
        ctx.shadowBlur = Math.round(Math.min(cardW, cardH) * 0.036);
        ctx.shadowOffsetX = 0;
        ctx.shadowOffsetY = Math.round(Math.min(cardW, cardH) * 0.012);

        // Crisp off-white matte photographic print paper
        ctx.fillStyle = "#fafaf8";
        ctx.fillRect(-cardW / 2, -cardH / 2, cardW, cardH);

        ctx.shadowColor = "transparent";
        ctx.shadowBlur = 0;
        ctx.shadowOffsetX = 0;
        ctx.shadowOffsetY = 0;

        ctx.strokeStyle = "rgba(0, 0, 0, 0.08)";
        ctx.lineWidth = 2;
        ctx.strokeRect(-cardW / 2, -cardH / 2, cardW, cardH);

        drawFilteredMedia(ctx, img, {
          dx: -cardW / 2 + sidePad,
          dy: -cardH / 2 + topPad,
          dw: Math.max(10, cardW - sidePad * 2),
          dh: Math.max(10, cardH - topPad - botPad),
          filterId: filterId ?? photo?.filterId ?? "original",
          monochrome,
          monochromeIntensity,
          adjustments,
          mirrored: false,
          sourceWidth: img.naturalWidth || img.width,
          sourceHeight: img.naturalHeight || img.height,
          radius: 0,
          framing: photo?.framing ?? null,
        });

        ctx.restore();
      } else if (photo?.polaroid) {
        const variant = polaroidVariants[idx % polaroidVariants.length];
        const cardW = w * variant.scale;
        const cardH = h * variant.scale;
        const thin = Math.round(Math.min(cardW, cardH) * 0.065);
        const thick = Math.round(Math.min(cardW, cardH) * 0.175);
        const padLeft = variant.thickSide === "left" ? thick : thin;
        const padRight = variant.thickSide === "right" ? thick : thin;
        const padTop = thin;
        const padBottom = variant.thickSide === "bottom" ? thick : thin;

        ctx.save();
        ctx.translate(x + w / 2, y + h / 2);
        ctx.rotate((variant.angleDeg * Math.PI) / 180);

        // Soft Polaroid drop shadow
        ctx.shadowColor = "rgba(0, 0, 0, 0.42)";
        ctx.shadowBlur = Math.round(Math.min(cardW, cardH) * 0.045);
        ctx.shadowOffsetX = 0;
        ctx.shadowOffsetY = Math.round(Math.min(cardW, cardH) * 0.015);

        // Glossy off-white Instax/Polaroid paper card
        ctx.fillStyle = "#f7f7f5";
        ctx.beginPath();
        ctx.roundRect(-cardW / 2, -cardH / 2, cardW, cardH, 6);
        ctx.fill();

        // Clear shadow before drawing inner photo & subtle border
        ctx.shadowColor = "transparent";
        ctx.shadowBlur = 0;
        ctx.shadowOffsetX = 0;
        ctx.shadowOffsetY = 0;

        ctx.strokeStyle = "rgba(0, 0, 0, 0.08)";
        ctx.lineWidth = 2;
        ctx.stroke();

        const innerX = -cardW / 2 + padLeft;
        const innerY = -cardH / 2 + padTop;
        const innerW = Math.max(10, cardW - padLeft - padRight);
        const innerH = Math.max(10, cardH - padTop - padBottom);

        drawFilteredMedia(ctx, img, {
          dx: innerX,
          dy: innerY,
          dw: innerW,
          dh: innerH,
          filterId: filterId ?? photo?.filterId ?? "original",
          monochrome,
          monochromeIntensity,
          adjustments,
          mirrored: false,
          sourceWidth: img.naturalWidth || img.width,
          sourceHeight: img.naturalHeight || img.height,
          radius: 2,
          framing: photo?.framing ?? null,
        });

        ctx.restore();
      } else {
        drawFilteredMedia(ctx, img, {
          dx: x,
          dy: y,
          dw: w,
          dh: h,
          filterId: filterId ?? photo?.filterId ?? "original",
          monochrome,
          monochromeIntensity,
          adjustments,
          mirrored: false, // Raw photo is already stored mirrored to match preview
          sourceWidth: img.naturalWidth || img.width,
          sourceHeight: img.naturalHeight || img.height,
          radius: dims.slotRadius,
          framing: photo?.framing ?? null,
        });
      }
    } else {
      ctx.save();
      ctx.fillStyle = slotEmptyColor;
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, dims.slotRadius);
      ctx.fill();

      ctx.strokeStyle = borderColor;
      ctx.lineWidth = 3;
      ctx.setLineDash([14, 10]);
      ctx.beginPath();
      ctx.roundRect(x + 10, y + 10, w - 20, h - 20, dims.slotRadius);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = subTextColor;
      ctx.font = `600 ${layout === "strip" ? 84 : layout === "grid3x3" ? 54 : 68}px ui-monospace, SFMono-Regular, Menlo, monospace`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(`0${idx + 1}`, x + w / 2, y + h / 2);
      ctx.restore();
    }
  }

  // === PROCEDURAL DESIGN FRAME OVERLAY DETAILS ===
  if (designFrameId === "film-strip") {
    // 35mm filmstrip white rounded-rectangle sprocket holes along left & right edges + vintage edge numbers
    ctx.save();
    const holeW = Math.max(18, Math.round(dims.paddingX * 0.44));
    const holeH = Math.round(holeW * 1.24);
    const holeRadius = Math.max(4, Math.round(holeW * 0.22));
    const leftX = Math.round((dims.paddingX - holeW) * 0.42);
    const rightX = dims.width - dims.paddingX + Math.round((dims.paddingX - holeW) * 0.58);
    const pitch = Math.round(holeH * 1.72);
    const startY = Math.round(holeH * 0.45);

    ctx.fillStyle = "#f4f1ea";
    for (let hy = startY; hy + holeH < dims.height - startY * 0.4; hy += pitch) {
      ctx.beginPath();
      ctx.roundRect(leftX, hy, holeW, holeH, holeRadius);
      ctx.roundRect(rightX, hy, holeW, holeH, holeRadius);
      ctx.fill();
    }

    // Subtle vintage frame numbers along the inner-left edge beside each slot
    const monoFont = 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
    ctx.fillStyle = "rgba(232, 206, 168, 0.72)";
    ctx.font = `600 ${Math.max(12, Math.round(dims.paddingX * 0.2))}px ${monoFont}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const numX = Math.round(dims.paddingX * 0.84);
    slotRects.forEach((r, idx) => {
      const code = idx % 2 === 0 ? `${32 + Math.floor(idx / 2)}` : `${32 + Math.floor(idx / 2)}A ▸`;
      ctx.save();
      ctx.translate(numX, r.y + r.h * 0.28);
      ctx.rotate(-Math.PI / 2);
      ctx.fillText(code, 0, 0);
      ctx.restore();
    });

    // Thin crisp border around every frame window
    ctx.strokeStyle = "rgba(255,255,255,0.16)";
    ctx.lineWidth = 2;
    slotRects.forEach((r) => ctx.strokeRect(r.x, r.y, r.w, r.h));
    ctx.restore();
  } else if (designFrameId === "contact-sheet") {
    // Medium-format analog contact sheet markings & subtle distressed film edge dust
    ctx.save();
    const monoFont = 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
    const fontSize = Math.max(12, Math.round(Math.min(dims.gap, dims.paddingX) * 0.34));
    ctx.fillStyle = "rgba(236, 236, 232, 0.84)";
    ctx.font = `700 ${fontSize}px ${monoFont}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    slotRects.forEach((r, idx) => {
      const leftLabelX = r.x - Math.max(11, Math.round(dims.gap * 0.42));
      const rightLabelX = r.x + r.w + Math.max(11, Math.round(dims.gap * 0.42));
      const isFirstCol = r.x <= dims.paddingX + 4;
      const isLastCol = r.x + r.w >= dims.width - dims.paddingX - 4;

      // Top/bottom vertical edge markers
      if (isFirstCol) {
        ctx.save();
        ctx.translate(Math.round(dims.paddingX * 0.55), r.y + r.h * 0.22);
        ctx.rotate(Math.PI / 2);
        ctx.fillText(`▸ ${12 + idx}`, 0, 0);
        ctx.restore();
      } else {
        ctx.save();
        ctx.translate(leftLabelX, r.y + r.h * 0.16);
        ctx.rotate(Math.PI / 2);
        ctx.fillText(`BIIOU 2010TX`, 0, 0);
        ctx.restore();
        ctx.save();
        ctx.translate(leftLabelX, r.y + r.h * 0.52);
        ctx.rotate(Math.PI / 2);
        ctx.fillText(`${64 + idx}`, 0, 0);
        ctx.restore();
      }

      if (isLastCol) {
        ctx.save();
        ctx.translate(dims.width - Math.round(dims.paddingX * 0.55), r.y + r.h * 0.16);
        ctx.rotate(Math.PI / 2);
        ctx.fillText(`BIIOU 2010TX`, 0, 0);
        ctx.restore();
        ctx.save();
        ctx.translate(dims.width - Math.round(dims.paddingX * 0.55), r.y + r.h * 0.78);
        ctx.rotate(Math.PI / 2);
        ctx.fillText(`▸ ${23 + idx}`, 0, 0);
        ctx.restore();
      } else {
        ctx.save();
        ctx.translate(rightLabelX, r.y + r.h * 0.8);
        ctx.rotate(Math.PI / 2);
        ctx.fillText(`${90 + idx}`, 0, 0);
        ctx.restore();
      }

      // Subtle distressed white analog dust line between stacked vertical frames
      if (r.y + r.h < dims.height - dims.footerHeight - dims.gap) {
        const lineY = r.y + r.h + Math.round(dims.gap * 0.5);
        ctx.fillStyle = "rgba(255,255,255,0.48)";
        for (let s = 0; s < 14; s++) {
          const sx = r.x + ((idx * 97 + s * 131) % Math.max(40, r.w - 30));
          const sw = 4 + ((s * 7 + idx * 3) % 22);
          const sh = 1 + ((s + idx) % 3);
          ctx.fillRect(sx, lineY + ((s % 5) - 2) * 2, sw, sh);
        }
        ctx.fillStyle = "rgba(236, 236, 232, 0.84)";
      }
    });

    ctx.restore();
  }

  // Text & brand logo area (adapts naturally per layout & presence of caption/date)
  const footerTop = dims.height - dims.footerHeight;
  const trimmedCaption = caption.trim();
  const hasCaption = trimmedCaption.length > 0;
  const hasDate = showDate && dateText.trim().length > 0;
  const hasText = hasCaption || hasDate;

  let logoImg: HTMLImageElement | null = null;
  if (showLogo) {
    try {
      logoImg = await loadImage(BRAND_LOGO_URL);
    } catch {
      logoImg = null;
    }
  }

  const naturalRatio =
    logoImg && logoImg.naturalWidth > 0 && logoImg.naturalHeight > 0
      ? logoImg.naturalWidth / logoImg.naturalHeight
      : 1;

  // Determine logo height & center coordinates based on layout + text presence
  let logoHeight = 0;
  let logoCenterX = dims.width / 2;
  let logoCenterY = footerTop + dims.footerHeight / 2;

  if (logoImg) {
    if (layout === "rows3" || layout === "hero3") {
      logoHeight = Math.round(dims.paddingTop * 0.46);
      logoCenterX = dims.width / 2;
      logoCenterY = Math.round(dims.paddingTop * 0.52);
    } else if (layout === "diagonal2") {
      // Bottom-left empty space: untouched per user request (perfect size)
      const zoneX = dims.paddingX + dims.slotWidth / 2;
      const zoneY = dims.paddingTop + dims.slotHeight + dims.gap;
      logoHeight = Math.round(dims.slotHeight * 0.095);
      logoCenterX = zoneX;
      logoCenterY = zoneY + Math.round(dims.slotHeight * 0.5);
    } else if (layout === "grid3x3") {
      logoHeight = Math.round(dims.footerHeight * (hasText ? 0.38 : 0.46));
      const lw = Math.round(logoHeight * naturalRatio);
      logoCenterX = dims.width - dims.paddingX - Math.round(lw / 2);
      logoCenterY = footerTop + Math.round(dims.footerHeight * 0.5);
    } else if (layout === "grid") {
      logoHeight = Math.round(dims.footerHeight * (hasText ? 0.35 : 0.42));
      const lw = Math.round(logoHeight * naturalRatio);
      logoCenterX = hasText
        ? dims.width - dims.paddingX - Math.round(lw / 2)
        : Math.round(dims.width / 2);
      logoCenterY = footerTop + Math.round(dims.footerHeight * 0.5);
    } else {
      // strip: centered when no text; shifts smoothly to bottom-right when text is shown
      logoHeight = Math.round(dims.footerHeight * (hasText ? 0.29 : 0.34));
      const lw = Math.round(logoHeight * naturalRatio);
      logoCenterX = hasText
        ? dims.width - dims.paddingX - Math.round(lw / 2)
        : Math.round(dims.width / 2);
      logoCenterY = footerTop + Math.round(dims.footerHeight * 0.5);
    }
  }

  const logoWidth = Math.round(logoHeight * naturalRatio);

  ctx.save();
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  const captionFont = getCaptionFont(captionFontId);
  const customCaptionColor =
    captionColorId === "custom"
      ? customCaptionColorProp
      : getCaptionColor(captionColorId).color;
  const resolvedCaptionColor = customCaptionColor ?? textColor;
  const resolvedDateColor = customCaptionColor ?? subTextColor;
  const monoStack =
    'ui-monospace, SFMono-Regular, "SF Mono", Menlo, Consolas, monospace';

  // Independent caption & date positions
  const defaults = getDefaultTextPositions(layout, dims, hasCaption, hasDate);
  const resolvedCaptionPos = captionPosition ?? defaults.captionPos;
  const resolvedDatePos = datePosition ?? defaults.datePos;

  const captionMaxWidth =
    captionPosition || layout === "rows3" || layout === "hero3"
      ? dims.width - dims.paddingX * 2
      : layout === "diagonal2"
        ? dims.slotWidth - 36
        : dims.width - dims.paddingX * 2 - (logoImg ? logoWidth * 2 + 28 : 0);

  if (hasCaption) {
    // Give flowing script fonts slightly larger draw size for balanced optical weight
    const captionBaseSize = layout === "strip" ? 54 : layout === "diagonal2" ? 48 : 58;
    const captionSize = captionFontId === "script" ? Math.round(captionBaseSize * 1.24) : captionBaseSize;
    ctx.font = `${captionFontId === "script" ? "400" : "700"} ${captionSize}px ${captionFont.fontFamily}`;
    drawLegibleText(
      ctx,
      trimmedCaption,
      Math.round(resolvedCaptionPos.x * dims.width),
      Math.round(resolvedCaptionPos.y * dims.height),
      resolvedCaptionColor,
      captionMaxWidth
    );
  }

  if (hasDate) {
    ctx.font = `500 ${layout === "diagonal2" ? 32 : layout === "strip" ? 38 : 40}px ${monoStack}`;
    ctx.letterSpacing = "4px";
    drawLegibleText(
      ctx,
      dateText,
      Math.round(resolvedDatePos.x * dims.width),
      Math.round(resolvedDatePos.y * dims.height),
      resolvedDateColor
    );
  }

  if (logoImg && logoWidth > 0 && logoHeight > 0) {
    const resolvedLogoColor =
      (logoColorId === "custom"
        ? customLogoColorProp
        : getCaptionColor(logoColorId).color) ?? textColor;
    const tintedLogo = createTintedLogoCanvas(logoImg, resolvedLogoColor, logoWidth, logoHeight);
    const lightLogo = isLightColor(resolvedLogoColor);
    ctx.save();
    ctx.shadowColor = lightLogo ? "rgba(0, 0, 0, 0.5)" : "rgba(255, 255, 255, 0.45)";
    ctx.shadowBlur = 8;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 1;
    ctx.translate(logoCenterX, logoCenterY);
    ctx.rotate((24 * Math.PI) / 180);
    ctx.drawImage(tintedLogo, -logoWidth / 2, -logoHeight / 2, logoWidth, logoHeight);
    ctx.restore();
  }

  ctx.restore();
}

/** Output scales tried in order; later ones only when the device cannot allocate/encode the full canvas. */
const EXPORT_SCALE_STEPS = [1, 0.75, 0.5, 0.35];

export interface CompositeExportResult {
  blob: Blob;
  width: number;
  height: number;
  scale: number;
}

/**
 * Renders the final PNG on an offscreen canvas at full resolution (independent of
 * devicePixelRatio / on-screen size). If the browser (e.g. iOS Safari) fails to allocate the
 * canvas, returns a blank image or cannot encode it, retries at progressively smaller scales
 * instead of saving an empty file.
 */
export async function renderCompositeToBlob(
  options: CompositeRenderOptions
): Promise<CompositeExportResult> {
  // Ensure self-hosted custom fonts (e.g. Great Vibes) are ready before drawing final PNG
  if (typeof document !== "undefined" && document.fonts?.ready) {
    try {
      await document.fonts.ready;
    } catch {
      // Proceed with fallback font if font readiness rejects
    }
  }

  let lastError: unknown = null;
  for (const scale of EXPORT_SCALE_STEPS) {
    const canvas = document.createElement("canvas");
    try {
      await renderCompositeToCanvas(canvas, { ...options, outputScale: scale });
      const ctx = canvas.getContext("2d");
      if (!ctx || canvas.width === 0 || canvas.height === 0) {
        throw new Error("캔버스를 만들 수 없습니다.");
      }
      // The frame background is opaque, so a transparent probe pixel means a failed/blank canvas
      const probe = ctx.getImageData(Math.floor(canvas.width / 2), Math.floor(canvas.height / 2), 1, 1);
      if (probe.data[3] === 0) throw new Error("빈 캔버스가 감지되었습니다.");
      const blob = await canvasToBlob(canvas);
      if (blob.size < 1024) throw new Error("PNG 생성 결과가 비어 있습니다.");
      return { blob, width: canvas.width, height: canvas.height, scale };
    } catch (err) {
      lastError = err;
    } finally {
      // Release backing store promptly (important for iOS canvas memory budget)
      canvas.width = 0;
      canvas.height = 0;
    }
  }
  throw lastError instanceof Error ? lastError : new Error("PNG 파일 생성에 실패했습니다.");
}

export function canvasToBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error("PNG 파일 생성에 실패했습니다."));
          return;
        }
        resolve(blob);
      },
      "image/png",
      1
    );
  });
}
