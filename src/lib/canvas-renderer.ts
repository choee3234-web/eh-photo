import { drawFilteredMedia } from "./filters";
import {
  type BackdropId,
  type CapturedPhoto,
  type FilterId,
  type FrameColorId,
  getBackdropConfig,
  getFrameColor,
  type LayoutType,
  SLOT_ASPECT_RATIO,
} from "./photobooth";

export interface CompositeRenderOptions {
  photos: (CapturedPhoto | null)[];
  layout: LayoutType;
  frameColorId: FrameColorId;
  /** When set, uses the selected default or custom studio backdrop image as the frame background */
  frameBackdropId?: BackdropId | null;
  customBackdropUrl?: string | null;
  filterId: FilterId;
  caption: string;
  dateText: string;
  showDate: boolean;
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
    const paddingX = 68;
    const paddingTop = 68;
    const gap = 38;
    const footerHeight = 250;
    const slotWidth = width - paddingX * 2;
    const slotHeight = Math.round(slotWidth / SLOT_ASPECT_RATIO);
    const height = paddingTop + slotHeight * 4 + gap * 3 + footerHeight;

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
      slotRadius: 10,
    };
  }

  if (layout === "grid3x3") {
    const width = 2200;
    const paddingX = 76;
    const paddingTop = 76;
    const gap = 32;
    const footerHeight = 220;
    const slotWidth = Math.floor((width - paddingX * 2 - gap * 2) / 3);
    const slotHeight = Math.round(slotWidth / SLOT_ASPECT_RATIO);
    const height = paddingTop + slotHeight * 3 + gap * 2 + footerHeight;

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
      slotRadius: 10,
    };
  }

  // 2x2 grid layout
  const width = 2000;
  const paddingX = 76;
  const paddingTop = 76;
  const gap = 38;
  const footerHeight = 230;
  const slotWidth = Math.floor((width - paddingX * 2 - gap) / 2);
  const slotHeight = Math.round(slotWidth / SLOT_ASPECT_RATIO);
  const height = paddingTop + slotHeight * 2 + gap + footerHeight;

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

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("이미지를 불러올 수 없습니다."));
    img.src = src;
  });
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
    filterId,
    caption,
    dateText,
    showDate,
  } = options;
  const dims = getCompositeDimensions(layout);
  const color = getFrameColor(frameColorId);
  const backdrop = frameBackdropId
    ? getBackdropConfig(frameBackdropId, customBackdropUrl)
    : null;

  canvas.width = dims.width;
  canvas.height = dims.height;

  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Canvas 2D 컨텍스트를 생성할 수 없습니다.");
  }

  let textColor = color.text;
  let subTextColor = color.subText;
  let borderColor = color.border;
  let slotEmptyColor = color.slotEmpty;

  if (backdrop) {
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

  // Draw each slot
  for (let idx = 0; idx < dims.cutCount; idx++) {
    const col = idx % dims.cols;
    const row = Math.floor(idx / dims.cols);
    const x = dims.paddingX + col * (dims.slotWidth + dims.gap);
    const y = dims.paddingTop + row * (dims.slotHeight + dims.gap);
    const img = loadedImages[idx];

    if (img) {
      drawFilteredMedia(ctx, img, {
        dx: x,
        dy: y,
        dw: dims.slotWidth,
        dh: dims.slotHeight,
        filterId,
        mirrored: false, // Raw photo is already stored mirrored to match preview
        sourceWidth: img.naturalWidth || img.width,
        sourceHeight: img.naturalHeight || img.height,
        radius: dims.slotRadius,
      });
    } else {
      ctx.save();
      ctx.fillStyle = slotEmptyColor;
      ctx.beginPath();
      ctx.roundRect(x, y, dims.slotWidth, dims.slotHeight, dims.slotRadius);
      ctx.fill();

      ctx.strokeStyle = borderColor;
      ctx.lineWidth = 3;
      ctx.setLineDash([14, 10]);
      ctx.beginPath();
      ctx.roundRect(x + 10, y + 10, dims.slotWidth - 20, dims.slotHeight - 20, dims.slotRadius);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = subTextColor;
      ctx.font = `600 ${layout === "strip" ? 84 : layout === "grid3x3" ? 54 : 68}px ui-monospace, SFMono-Regular, Menlo, monospace`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(`0${idx + 1}`, x + dims.slotWidth / 2, y + dims.slotHeight / 2);
      ctx.restore();
    }
  }

  // Footer text area (custom caption + date stamp)
  const footerTop = dims.height - dims.footerHeight;
  const centerX = dims.width / 2;
  const trimmedCaption = caption.trim();
  const hasCaption = trimmedCaption.length > 0;
  const hasDate = showDate && dateText.trim().length > 0;

  ctx.save();
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  const fontStack =
    '"Pretendard Variable", "Pretendard", "Apple SD Gothic Neo", "Malgun Gothic", "Noto Sans KR", ui-sans-serif, system-ui, sans-serif';
  const monoStack =
    'ui-monospace, SFMono-Regular, "SF Mono", Menlo, Consolas, monospace';

  if (hasCaption && hasDate) {
    ctx.fillStyle = textColor;
    ctx.font = `700 ${layout === "strip" ? 56 : 58}px ${fontStack}`;
    ctx.fillText(
      trimmedCaption,
      centerX,
      footerTop + dims.footerHeight * 0.42,
      dims.width - dims.paddingX * 2
    );

    ctx.fillStyle = subTextColor;
    ctx.font = `500 36px ${monoStack}`;
    ctx.letterSpacing = "4px";
    ctx.fillText(dateText, centerX, footerTop + dims.footerHeight * 0.72);
  } else if (hasCaption) {
    ctx.fillStyle = textColor;
    ctx.font = `700 ${layout === "strip" ? 58 : 62}px ${fontStack}`;
    ctx.fillText(
      trimmedCaption,
      centerX,
      footerTop + dims.footerHeight * 0.52,
      dims.width - dims.paddingX * 2
    );
  } else if (hasDate) {
    ctx.fillStyle = textColor;
    ctx.font = `600 ${layout === "strip" ? 42 : 44}px ${monoStack}`;
    ctx.letterSpacing = "5px";
    ctx.fillText(dateText, centerX, footerTop + dims.footerHeight * 0.52);
  }

  ctx.restore();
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
