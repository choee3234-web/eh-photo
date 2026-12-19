export type LayoutType = "strip" | "grid" | "grid3x3";

export type FrameColorId = "black" | "white" | "pink" | "sky" | "butter";

export type DefaultBackdropId =
  | "pink-flower"
  | "argyle-plaid"
  | "vintage-floral"
  | "star-sage"
  | "wool-plaid";

export type BackdropId = DefaultBackdropId | "custom";

export type FilterId = "original" | "bw" | "warm" | "bright";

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
  description: string;
  cssFilter: string;
  swatchGradient: string;
}

export interface CapturedPhoto {
  /** Mirror-applied raw image data URL (without filter, so filter/B&W toggles apply cleanly). */
  rawDataUrl: string;
  /** Timestamp when this shot was taken. */
  takenAt: number;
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
    id: "grid3x3",
    label: "3×3 바둑판형",
    shortLabel: "3×3 그리드",
    description: "아홉 가지 표정을 담는 와이드 프레임 (총 9컷)",
    cutCount: 9,
    cols: 3,
    rows: 3,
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
    label: "다이아 체크",
    imageUrl: "/backdrops/argyle-plaid.jpg",
    isLight: false,
    frameText: "#fff8f1",
    frameSubText: "#e8d5c2",
    frameBorder: "rgba(255,244,230,0.24)",
    slotEmpty: "rgba(12,10,10,0.45)",
    frameScrim: "rgba(16, 12, 12, 0.24)",
  },
  {
    id: "vintage-floral",
    label: "빈티지 플로럴",
    imageUrl: "/backdrops/vintage-floral.jpg",
    isLight: true,
    frameText: "#47352f",
    frameSubText: "#7a6158",
    frameBorder: "rgba(71,53,47,0.18)",
    slotEmpty: "rgba(71,53,47,0.12)",
    frameScrim: "rgba(255, 249, 244, 0.14)",
  },
  {
    id: "star-sage",
    label: "세이지 스타",
    imageUrl: "/backdrops/star-sage.jpg",
    isLight: false,
    frameText: "#fffaf2",
    frameSubText: "#e6eadb",
    frameBorder: "rgba(255,250,240,0.28)",
    slotEmpty: "rgba(22,30,20,0.34)",
    frameScrim: "rgba(26, 36, 24, 0.18)",
  },
  {
    id: "wool-plaid",
    label: "울 체크",
    imageUrl: "/backdrops/wool-plaid.jpg",
    isLight: false,
    frameText: "#fdf6ec",
    frameSubText: "#dfd0bd",
    frameBorder: "rgba(253,246,236,0.22)",
    slotEmpty: "rgba(16,10,10,0.42)",
    frameScrim: "rgba(18, 10, 10, 0.22)",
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
    label: "원본",
    description: "자연스러운 기본 색감",
    cssFilter: "none",
    swatchGradient: "linear-gradient(135deg, #f3e7d9 0%, #d8c8b8 100%)",
  },
  {
    id: "bw",
    label: "흑백",
    description: "선명한 고대비 모노톤",
    cssFilter: "grayscale(1) contrast(1.38) brightness(1.04)",
    swatchGradient: "linear-gradient(135deg, #f4f4f5 0%, #18181b 100%)",
  },
  {
    id: "warm",
    label: "따뜻한 필름",
    description: "노을빛 아날로그 무드",
    cssFilter: "sepia(0.28) saturate(1.16) contrast(1.06) brightness(1.03)",
    swatchGradient: "linear-gradient(135deg, #f9d8a7 0%, #c98657 100%)",
  },
  {
    id: "bright",
    label: "맑고 밝은 톤",
    description: "화사하고 투명한 뽀샤시",
    cssFilter: "brightness(1.12) contrast(0.95) saturate(1.08)",
    swatchGradient: "linear-gradient(135deg, #ffffff 0%, #f9dce6 100%)",
  },
];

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
