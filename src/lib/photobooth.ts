export type LayoutType = "strip" | "grid" | "rows3" | "diagonal2" | "grid3x3" | "hero3";

export type FrameColorId = "black" | "white" | "pink" | "sky" | "butter";

export type DesignFrameId = "film-strip" | "contact-sheet" | "polaroid-collage";

export interface DesignFrameConfig {
  id: DesignFrameId;
  label: string;
  background: string;
  text: string;
  subText: string;
  border: string;
  slotEmpty: string;
}

export const DESIGN_FRAMES: DesignFrameConfig[] = [
  {
    id: "film-strip",
    label: "35mm 필름",
    background: "#070709",
    text: "#f5efe6",
    subText: "#b8a995",
    border: "rgba(255,255,255,0.16)",
    slotEmpty: "#18181b",
  },
  {
    id: "contact-sheet",
    label: "필름 시트",
    background: "#050506",
    text: "#f4f4f5",
    subText: "#a1a1aa",
    border: "rgba(255,255,255,0.14)",
    slotEmpty: "#161618",
  },
  {
    id: "polaroid-collage",
    label: "폴라로이드",
    background: "#eaeae6",
    text: "#27272a",
    subText: "#71717a",
    border: "rgba(0,0,0,0.08)",
    slotEmpty: "#d9d9d4",
  },
];

export function getDesignFrame(id: DesignFrameId): DesignFrameConfig {
  return DESIGN_FRAMES.find((f) => f.id === id) ?? DESIGN_FRAMES[0];
}

export type DefaultBackdropId =
  | "pink-flower"
  | "argyle-plaid"
  | "vintage-floral"
  | "star-sage"
  | "wool-plaid";

export type BackdropId = DefaultBackdropId | "custom";

export type FilterId = "original" | "warm" | "cool" | "film";

export interface PhotoAdjustments {
  brightness: number; // -50 .. +50
  contrast: number;   // -50 .. +50
  saturate: number;   // -50 .. +50
  warmth: number;     // -50 .. +50
}

export const DEFAULT_PHOTO_ADJUSTMENTS: PhotoAdjustments = {
  brightness: 0,
  contrast: 0,
  saturate: 0,
  warmth: 0,
};

export type CaptionFontId = "sans" | "serif" | "script" | "mono" | "rounded";

export type CaptionColorId = "auto" | "white" | "black" | "rose" | "gold" | "sky" | "mint" | "custom";

export interface CaptionFontConfig {
  id: CaptionFontId;
  label: string;
  fontFamily: string;
  previewClass: string;
}

export interface CaptionColorConfig {
  id: CaptionColorId;
  label: string;
  color: string | null;
  swatch: string;
}

export type TimerSeconds = 3 | 5;

export type BoothPhase = "idle" | "countdown" | "rest" | "retake-countdown";

export interface BackdropConfig {
  id: BackdropId;
  label: string;
  imageUrl: string;
  isLight: boolean;
  frameText: string;
  frameSubText: string;
  frameBorder: string;
  slotEmpty: string;
  /** Subtle overlay scrim over backdrop photo inside frame for legibility */
  frameScrim: string;
}

export interface FrameColorConfig {
  id: FrameColorId;
  label: string;
  background: string;
  text: string;
  subText: string;
  border: string;
  swatch: string;
  slotEmpty: string;
}

export interface FilterConfig {
  id: FilterId;
  label: string;
  cssFilter: string;
  swatchGradient: string;
}

export interface CapturedPhoto {
  /** Mirror-applied raw image data URL with the shot filter baked in or paired below. */
  rawDataUrl: string;
  /** The filter selected at capture time (cannot be switched after shooting). */
  filterId: FilterId;
  /** Timestamp when this shot was taken. */
  takenAt: number;
  /** Optional per-cut framing (zoom + pan). Travels with the photo on swap. */
  framing?: PhotoFraming;
  /** Optional Polaroid/Instax paper border around this cut inside the frame. */
  polaroid?: boolean;
}

export interface LayoutConfig {
  id: LayoutType;
  label: string;
  shortLabel: string;
  description: string;
  cutCount: number;
  cols: number;
  rows: number;
}

export const LAYOUT_OPTIONS: LayoutConfig[] = [
  {
    id: "strip",
    label: "세로 1×4 스트립형",
    shortLabel: "1×4 스트립",
    description: "클래식한 인생네컷 세로 프레임 (총 4컷)",
    cutCount: 4,
    cols: 1,
    rows: 4,
  },
  {
    id: "grid",
    label: "2×2 바둑판형",
    shortLabel: "2×2 바둑판",
    description: "한눈에 보기 좋은 균형 잡힌 프레임 (총 4컷)",
    cutCount: 4,
    cols: 2,
    rows: 2,
  },
  {
    id: "rows3",
    label: "가로 3단 프레임",
    shortLabel: "3단 와이드",
    description: "시원한 가로 3컷 프레임 (총 3컷)",
    cutCount: 3,
    cols: 1,
    rows: 3,
  },
  {
    id: "diagonal2",
    label: "2컷 대각선 프레임",
    shortLabel: "2컷 대각선",
    description: "여백과 균형이 돋보이는 2컷 프레임 (총 2컷)",
    cutCount: 2,
    cols: 2,
    rows: 2,
  },
  {
    id: "grid3x3",
    label: "3×3 바둑판형",
    shortLabel: "3×3 그리드",
    description: "아홉 가지 표정을 담는 와이드 프레임 (총 9컷)",
    cutCount: 9,
    cols: 3,
    rows: 3,
  },
  {
    id: "hero3",
    label: "1+3 히어로 프레임",
    shortLabel: "1+3 히어로",
    description: "메인 1컷과 하단 3컷 포인트 프레임 (총 4컷)",
    cutCount: 4,
    cols: 3,
    rows: 2,
  },
];

export function getLayoutConfig(id: LayoutType): LayoutConfig {
  return LAYOUT_OPTIONS.find((item) => item.id === id) ?? LAYOUT_OPTIONS[0];
}

export function getCutCount(layout: LayoutType): number {
  return getLayoutConfig(layout).cutCount;
}

export const BACKDROPS: BackdropConfig[] = [
  {
    id: "pink-flower",
    label: "핑크 꽃",
    imageUrl: "/backdrops/pink-flower.jpg",
    isLight: false,
    frameText: "#fffaf7",
    frameSubText: "#f1e4dc",
    frameBorder: "rgba(255,255,255,0.28)",
    slotEmpty: "rgba(20,20,16,0.42)",
    frameScrim: "rgba(20, 22, 16, 0.22)",
  },
  {
    id: "argyle-plaid",
    label: "햇살 그림자",
    imageUrl: "/backdrops/argyle-plaid.jpg?v=3",
    isLight: true,
    frameText: "#27272a",
    frameSubText: "#52525b",
    frameBorder: "rgba(39,39,42,0.22)",
    slotEmpty: "rgba(24,24,27,0.2)",
    frameScrim: "rgba(255, 255, 255, 0.06)",
  },
  {
    id: "vintage-floral",
    label: "모노 키스",
    imageUrl: "/backdrops/vintage-floral.jpg?v=2",
    isLight: false,
    frameText: "#ffffff",
    frameSubText: "#e4e4e7",
    frameBorder: "rgba(255,255,255,0.26)",
    slotEmpty: "rgba(18,18,20,0.48)",
    frameScrim: "rgba(0, 0, 0, 0.12)",
  },
  {
    id: "star-sage",
    label: "크림 별",
    imageUrl: "/backdrops/star-sage.jpg?v=2",
    isLight: true,
    frameText: "#3f3a34",
    frameSubText: "#78716c",
    frameBorder: "rgba(63,58,52,0.18)",
    slotEmpty: "rgba(63,58,52,0.12)",
    frameScrim: "rgba(255, 252, 245, 0.08)",
  },
  {
    id: "wool-plaid",
    label: "로즈 가든",
    imageUrl: "/backdrops/wool-plaid.jpg?v=2",
    isLight: false,
    frameText: "#fff5f7",
    frameSubText: "#f1cfd6",
    frameBorder: "rgba(255,245,247,0.22)",
    slotEmpty: "rgba(18,16,16,0.52)",
    frameScrim: "rgba(16, 12, 12, 0.14)",
  },
];

export function createCustomBackdropConfig(imageUrl: string): BackdropConfig {
  return {
    id: "custom",
    label: "내 배경",
    imageUrl,
    isLight: false,
    frameText: "#ffffff",
    frameSubText: "#e4e4e7",
    frameBorder: "rgba(255,255,255,0.28)",
    slotEmpty: "rgba(0,0,0,0.38)",
    frameScrim: "rgba(0, 0, 0, 0.26)",
  };
}

export function getBackdropConfig(
  id: BackdropId,
  customBackdropUrl?: string | null
): BackdropConfig | null {
  if (id === "custom") {
    return customBackdropUrl ? createCustomBackdropConfig(customBackdropUrl) : null;
  }
  return BACKDROPS.find((b) => b.id === id) ?? BACKDROPS[0];
}

export const FRAME_COLORS: FrameColorConfig[] = [
  {
    id: "black",
    label: "블랙",
    background: "#000000",
    text: "#f5f5f4",
    subText: "#a1a1aa",
    border: "#2c2c30",
    swatch: "#000000",
    slotEmpty: "#18181b",
  },
  {
    id: "white",
    label: "화이트",
    background: "#ffffff",
    text: "#18181b",
    subText: "#71717a",
    border: "#e4e4e7",
    swatch: "#ffffff",
    slotEmpty: "#f4f4f5",
  },
  {
    id: "pink",
    label: "파스텔 핑크",
    background: "#fbd8e2",
    text: "#4e2233",
    subText: "#8a4d64",
    border: "#f0b9c9",
    swatch: "#fbd8e2",
    slotEmpty: "#f6c6d4",
  },
  {
    id: "sky",
    label: "스카이 블루",
    background: "#d3e9fb",
    text: "#1b3a57",
    subText: "#4d7191",
    border: "#b1d4f2",
    swatch: "#d3e9fb",
    slotEmpty: "#c1dff8",
  },
  {
    id: "butter",
    label: "버터 옐로우",
    background: "#fdf1b8",
    text: "#4a3d10",
    subText: "#7d6b2b",
    border: "#eedb87",
    swatch: "#fdf1b8",
    slotEmpty: "#f7e79e",
  },
];

export const FILTERS: FilterConfig[] = [
  {
    id: "original",
    label: "Original",
    cssFilter: "none",
    swatchGradient: "linear-gradient(135deg, #f3ede6 0%, #c8beb3 100%)",
  },
  {
    id: "warm",
    label: "Warm",
    cssFilter: "sepia(0.28) saturate(1.18) contrast(1.06) brightness(1.04)",
    swatchGradient: "linear-gradient(135deg, #fae0b4 0%, #cb8552 100%)",
  },
  {
    id: "cool",
    label: "Cool",
    cssFilter: "saturate(0.92) contrast(1.08) brightness(1.05) hue-rotate(8deg)",
    swatchGradient: "linear-gradient(135deg, #e0f2fe 0%, #6495c9 100%)",
  },
  {
    id: "film",
    label: "Film",
    cssFilter: "brightness(1.22) contrast(1.24) saturate(0.82)",
    swatchGradient: "linear-gradient(135deg, #ffffff 0%, #d4d0d8 55%, #3a3642 100%)",
  },
];

export const BW_CSS_FILTER = "grayscale(1) contrast(1.12) brightness(1.10)";

export const BRAND_LOGO_URL = "/images/biiou-logo.png";

export const CAPTION_FONTS: CaptionFontConfig[] = [
  {
    id: "sans",
    label: "고딕",
    fontFamily:
      '"Pretendard Variable", "Pretendard", "Apple SD Gothic Neo", "Malgun Gothic", "Noto Sans KR", ui-sans-serif, system-ui, sans-serif',
    previewClass: "font-sans",
  },
  {
    id: "serif",
    label: "명조",
    fontFamily: '"Noto Serif KR", "Batang", "Nanum Myeongjo", Georgia, serif',
    previewClass: "font-serif",
  },
  {
    id: "script",
    label: "필기체",
    fontFamily: '"Great Vibes", "Brush Script MT", "Apple Chancery", cursive',
    previewClass: "font-script",
  },
  {
    id: "mono",
    label: "모노",
    fontFamily: 'ui-monospace, SFMono-Regular, "SF Mono", Menlo, Consolas, monospace',
    previewClass: "font-mono",
  },
  {
    id: "rounded",
    label: "둥근체",
    fontFamily: '"Jua", "Apple SD Gothic Neo", "Malgun Gothic", ui-rounded, sans-serif',
    previewClass: "font-sans tracking-wide",
  },
];

export const CAPTION_COLORS: CaptionColorConfig[] = [
  { id: "auto", label: "자동", color: null, swatch: "linear-gradient(135deg, #ffffff 50%, #18181b 50%)" },
  { id: "white", label: "화이트", color: "#ffffff", swatch: "#ffffff" },
  { id: "black", label: "블랙", color: "#111111", swatch: "#111111" },
  { id: "rose", label: "로즈", color: "#fda4af", swatch: "#fda4af" },
  { id: "gold", label: "골드", color: "#fde68a", swatch: "#fde68a" },
  { id: "sky", label: "스카이", color: "#93c5fd", swatch: "#93c5fd" },
  { id: "mint", label: "민트", color: "#6ee7b7", swatch: "#6ee7b7" },
];

export function getCaptionFont(id: CaptionFontId): CaptionFontConfig {
  return CAPTION_FONTS.find((f) => f.id === id) ?? CAPTION_FONTS[0];
}

export function getCaptionColor(id: CaptionColorId): CaptionColorConfig {
  return CAPTION_COLORS.find((c) => c.id === id) ?? CAPTION_COLORS[0];
}

export const REST_SECONDS = 2;
export const MAX_CAPTION_LENGTH = 20;

export const SLOT_ASPECT_RATIO = 4 / 3;

export function getFrameColor(id: FrameColorId): FrameColorConfig {
  return FRAME_COLORS.find((color) => color.id === id) ?? FRAME_COLORS[0];
}

export function getFilterConfig(id: FilterId): FilterConfig {
  return FILTERS.find((filter) => filter.id === id) ?? FILTERS[0];
}

export function formatDateStamp(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}.${month}.${day}`;
}

export function formatFileTimestamp(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  const hours = String(date.getHours()).padStart(2, "0");
  const minutes = String(date.getMinutes()).padStart(2, "0");
  const seconds = String(date.getSeconds()).padStart(2, "0");
  return `${year}${month}${day}-${hours}${minutes}${seconds}`;
}

export interface CropRect {
  sx: number;
  sy: number;
  sw: number;
  sh: number;
}

/**
 * Computes object-cover source cropping rectangle so preview and final saved frames
 * match identically regardless of webcam/mobile sensor orientation.
 */
export function computeCoverCrop(
  sourceWidth: number,
  sourceHeight: number,
  targetAspect: number
): CropRect {
  if (sourceWidth <= 0 || sourceHeight <= 0 || targetAspect <= 0) {
    return { sx: 0, sy: 0, sw: sourceWidth, sh: sourceHeight };
  }

  const sourceAspect = sourceWidth / sourceHeight;

  if (sourceAspect > targetAspect) {
    const sw = sourceHeight * targetAspect;
    const sx = (sourceWidth - sw) / 2;
    return { sx, sy: 0, sw, sh: sourceHeight };
  }

  const sh = sourceWidth / targetAspect;
  const sy = (sourceHeight - sh) / 2;
  return { sx: 0, sy, sw: sourceWidth, sh };
}


/**
 * Per-cut framing. Resolution-independent:
 * - scale: 1 = default cover fit, up to MAX_FRAMING_SCALE
 * - offsetX / offsetY: photo translation as a fraction of the cut's width / height
 *   (positive = photo moves right / down).
 */
export interface PhotoFraming {
  scale: number;
  offsetX: number;
  offsetY: number;
}

export const DEFAULT_FRAMING: PhotoFraming = { scale: 1, offsetX: 0, offsetY: 0 };
export const MIN_FRAMING_SCALE = 1;
export const MAX_FRAMING_SCALE = 3;

export function isDefaultFraming(f?: PhotoFraming | null): boolean {
  return !f || (f.scale === 1 && f.offsetX === 0 && f.offsetY === 0);
}

/** Clamps scale and offsets so the photo always fully covers the cut (no empty margins). */
export function clampFraming(
  framing: PhotoFraming | undefined | null,
  sourceAspect: number,
  slotAspect: number
): PhotoFraming {
  const scale = Math.min(
    MAX_FRAMING_SCALE,
    Math.max(MIN_FRAMING_SCALE, Number.isFinite(framing?.scale) ? (framing?.scale as number) : 1)
  );
  if (!(sourceAspect > 0) || !(slotAspect > 0)) return { scale, offsetX: 0, offsetY: 0 };
  const kx = Math.max(1, sourceAspect / slotAspect);
  const ky = Math.max(1, slotAspect / sourceAspect);
  const maxX = Math.max(0, (scale * kx - 1) / 2);
  const maxY = Math.max(0, (scale * ky - 1) / 2);
  const ox = Number.isFinite(framing?.offsetX) ? (framing?.offsetX as number) : 0;
  const oy = Number.isFinite(framing?.offsetY) ? (framing?.offsetY as number) : 0;
  return {
    scale,
    offsetX: Math.min(maxX, Math.max(-maxX, ox)),
    offsetY: Math.min(maxY, Math.max(-maxY, oy)),
  };
}

/** Cover crop adjusted by clamped per-cut framing. Identical math for preview and final PNG. */
export function computeFramedCrop(
  sourceWidth: number,
  sourceHeight: number,
  targetAspect: number,
  framing?: PhotoFraming | null
): CropRect {
  const base = computeCoverCrop(sourceWidth, sourceHeight, targetAspect);
  if (isDefaultFraming(framing) || sourceWidth <= 0 || sourceHeight <= 0 || targetAspect <= 0) {
    return base;
  }
  const f = clampFraming(framing, sourceWidth / sourceHeight, targetAspect);
  const sw = base.sw / f.scale;
  const sh = base.sh / f.scale;
  const sx = base.sx + (base.sw - sw) / 2 - f.offsetX * sw;
  const sy = base.sy + (base.sh - sh) / 2 - f.offsetY * sh;
  return {
    sx: Math.min(sourceWidth - sw, Math.max(0, sx)),
    sy: Math.min(sourceHeight - sh, Math.max(0, sy)),
    sw,
    sh,
  };
}