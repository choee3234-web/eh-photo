"use client";

import * as React from "react";
import { ArrowLeftRight, Contrast, RotateCcw, ZoomIn, ZoomOut } from "lucide-react";
import { cn } from "cn";

import { Button } from "@/components/ui/button";
import {
  getCompositeDimensions,
  getDefaultTextPositions,
  getSlotRects,
  type NormalizedPoint,
  renderCompositeToCanvas,
} from "@/lib/canvas-renderer";
import { drawFilteredMedia } from "@/lib/filters";
import {
  type BackdropId,
  type CaptionColorId,
  type CaptionFontId,
  type CapturedPhoto,
  DEFAULT_FRAMING,
  type FilterId,
  type FrameColorId,
  getCutCount,
  type LayoutType,
  MAX_FRAMING_SCALE,
  MIN_FRAMING_SCALE,
  type PhotoAdjustments,
  type PhotoFraming,
  isDefaultFraming,
} from "@/lib/photobooth";

interface FramePreviewProps {
  photos: (CapturedPhoto | null)[];
  layout: LayoutType;
  frameColorId: FrameColorId;
  frameBackdropId: BackdropId | null;
  customBackdropUrl: string | null;
  filterId: FilterId;
  monochrome: boolean;
  monochromeIntensity: number;
  adjustments?: PhotoAdjustments;
  onToggleMonochrome: () => void;
  onChangeMonochromeIntensity: (intensity: number) => void;
  caption: string;
  captionFontId: CaptionFontId;
  captionColorId: CaptionColorId;
  customCaptionColor?: string | null;
  dateText: string;
  showDate: boolean;
  showLogo: boolean;
  logoColorId?: CaptionColorId;
  customLogoColor?: string | null;
  captionPosition?: NormalizedPoint | null;
  datePosition?: NormalizedPoint | null;
  onChangeCaptionPosition?: (pos: NormalizedPoint | null) => void;
  onChangeDatePosition?: (pos: NormalizedPoint | null) => void;
  onRetakeCut: (index: number) => void;
  onSwapCuts: (fromIndex: number, toIndex: number) => void;
  onChangeCutFraming?: (index: number, framing: PhotoFraming | null) => void;
  isBusy: boolean;
}

interface FilteredThumbProps {
  photo: CapturedPhoto;
  filterId: FilterId;
  monochrome: boolean;
  monochromeIntensity: number;
  adjustments?: PhotoAdjustments;
  index: number;
}

function FilteredThumb({
  photo,
  filterId,
  monochrome,
  monochromeIntensity,
  adjustments,
  index,
}: FilteredThumbProps) {
  const thumbRef = React.useRef<HTMLCanvasElement | null>(null);

  React.useEffect(() => {
    let active = true;
    const img = new Image();
    img.onload = () => {
      if (!active || !thumbRef.current) return;
      const canvas = thumbRef.current;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      ctx.clearRect(0, 0, canvas.width, canvas.height);
      drawFilteredMedia(ctx, img, {
        dx: 0,
        dy: 0,
        dw: canvas.width,
        dh: canvas.height,
        filterId,
        monochrome,
        monochromeIntensity,
        adjustments,
        mirrored: false,
        sourceWidth: img.naturalWidth || img.width,
        sourceHeight: img.naturalHeight || img.height,
      });
    };
    img.src = photo.rawDataUrl;

    return () => {
      active = false;
    };
  }, [photo.rawDataUrl, filterId, monochrome, monochromeIntensity, adjustments]);

  return (
    <canvas
      ref={thumbRef}
      width={320}
      height={240}
      aria-label={`${index + 1}번 촬영 컷`}
      className="h-full w-full object-cover pointer-events-none"
    />
  );
}

export function FramePreview({
  photos,
  layout,
  frameColorId,
  frameBackdropId,
  customBackdropUrl,
  filterId,
  monochrome,
  monochromeIntensity,
  adjustments,
  onToggleMonochrome,
  onChangeMonochromeIntensity,
  caption,
  captionFontId,
  captionColorId,
  customCaptionColor = null,
  dateText,
  showDate,
  showLogo,
  logoColorId = "auto",
  customLogoColor = null,
  captionPosition = null,
  datePosition = null,
  onChangeCaptionPosition,
  onChangeDatePosition,
  onRetakeCut,
  onSwapCuts,
  onChangeCutFraming,
  isBusy,
}: FramePreviewProps) {
  const canvasRef = React.useRef<HTMLCanvasElement | null>(null);
  const [rendering, setRendering] = React.useState(false);
  const [selectedSwapIdx, setSelectedSwapIdx] = React.useState<number | null>(null);
  const [draggedIdx, setDraggedIdx] = React.useState<number | null>(null);
  const [dragOverIdx, setDragOverIdx] = React.useState<number | null>(null);
  const [activeCutIdx, setActiveCutIdx] = React.useState<number>(0);

  const dims = getCompositeDimensions(layout);
  const totalCuts = getCutCount(layout);
  const slotRects = getSlotRects(layout, dims);
  const safeActiveCutIdx = activeCutIdx < totalCuts ? activeCutIdx : 0;
  const activeCutPhoto = photos[safeActiveCutIdx] ?? null;
  const activeCutFraming = activeCutPhoto?.framing ?? DEFAULT_FRAMING;

  // Direct on-preview framing (mobile 2-finger pinch + pan, desktop +/- buttons + pan) & text drag
  const pinchStateRef = React.useRef<{
    slotIdx: number;
    startDist: number;
    startFraming: PhotoFraming;
  } | null>(null);
  const cutPanStateRef = React.useRef<{
    slotIdx: number;
    startX: number;
    startY: number;
    slotPxW: number;
    slotPxH: number;
    startFraming: PhotoFraming;
  } | null>(null);
  const textDragStartRef = React.useRef<{
    x: number;
    y: number;
    target: "caption" | "date";
  } | null>(null);
  const hasCaption = caption.trim().length > 0;
  const hasDate = showDate && dateText.trim().length > 0;
  const hasAnyText = hasCaption || hasDate;
  const canDragText = hasAnyText && Boolean(onChangeCaptionPosition || onChangeDatePosition);

  const getNormalizedCoords = (clientX: number, clientY: number): NormalizedPoint | null => {
    if (!canvasRef.current) return null;
    const rect = canvasRef.current.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    return {
      x: Number(Math.min(0.88, Math.max(0.12, (clientX - rect.left) / rect.width)).toFixed(3)),
      y: Number(Math.min(0.94, Math.max(0.06, (clientY - rect.top) / rect.height)).toFixed(3)),
    };
  };

  const hitTestSlot = (clientX: number, clientY: number): number | null => {
    if (!canvasRef.current) return null;
    const rect = canvasRef.current.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    const cx = ((clientX - rect.left) / rect.width) * dims.width;
    const cy = ((clientY - rect.top) / rect.height) * dims.height;
    for (let i = 0; i < slotRects.length; i++) {
      const s = slotRects[i];
      if (cx >= s.x && cx <= s.x + s.w && cy >= s.y && cy <= s.y + s.h) {
        return i;
      }
    }
    return null;
  };

  const pickNearTextTarget = (pt: NormalizedPoint): "caption" | "date" | null => {
    if (!canDragText) return null;
    const defaults = getDefaultTextPositions(layout, dims, hasCaption, hasDate);
    const cPos = captionPosition ?? defaults.captionPos;
    const dPos = datePosition ?? defaults.datePos;
    const cDist = hasCaption ? Math.hypot(pt.x - cPos.x, pt.y - cPos.y) : Infinity;
    const dDist = hasDate ? Math.hypot(pt.x - dPos.x, pt.y - dPos.y) : Infinity;
    const minDist = Math.min(cDist, dDist);
    if (minDist > 0.14) return null;
    return cDist <= dDist ? "caption" : "date";
  };

  const applyDraggedPosition = (target: "caption" | "date", pt: NormalizedPoint) => {
    if (target === "caption") {
      onChangeCaptionPosition?.(pt);
    } else {
      onChangeDatePosition?.(pt);
    }
  };

  const clampScale = (val: number) =>
    Math.min(MAX_FRAMING_SCALE, Math.max(MIN_FRAMING_SCALE, Number(val.toFixed(2))));

  const handleCutZoomStep = (delta: number) => {
    if (!onChangeCutFraming || !activeCutPhoto) return;
    const nextScale = clampScale(activeCutFraming.scale + delta);
    if (nextScale <= MIN_FRAMING_SCALE) {
      onChangeCutFraming(safeActiveCutIdx, null);
    } else {
      onChangeCutFraming(safeActiveCutIdx, {
        ...activeCutFraming,
        scale: nextScale,
      });
    }
  };

  const handlePreviewTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (!onChangeCutFraming) return;
    if (e.touches.length === 2) {
      const midX = (e.touches[0].clientX + e.touches[1].clientX) / 2;
      const midY = (e.touches[0].clientY + e.touches[1].clientY) / 2;
      const hitIdx = hitTestSlot(midX, midY) ?? safeActiveCutIdx;
      const targetPhoto = photos[hitIdx];
      if (!targetPhoto) return;
      setActiveCutIdx(hitIdx);
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      pinchStateRef.current = {
        slotIdx: hitIdx,
        startDist: Math.max(10, Math.hypot(dx, dy)),
        startFraming: targetPhoto.framing ?? DEFAULT_FRAMING,
      };
      cutPanStateRef.current = null;
      textDragStartRef.current = null;
    }
  };

  const handlePreviewTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (!onChangeCutFraming) return;
    if (e.touches.length === 2 && pinchStateRef.current) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      const dist = Math.hypot(dx, dy);
      const { slotIdx, startDist, startFraming } = pinchStateRef.current;
      const nextScale = clampScale((dist / startDist) * startFraming.scale);
      if (nextScale <= MIN_FRAMING_SCALE) {
        onChangeCutFraming(slotIdx, null);
      } else {
        onChangeCutFraming(slotIdx, { ...startFraming, scale: nextScale });
      }
    }
  };

  const handlePreviewTouchEnd = () => {
    pinchStateRef.current = null;
  };

  React.useEffect(() => {
    let cancelled = false;
    const canvas = canvasRef.current;
    if (!canvas) return;

    setRendering(true);
    renderCompositeToCanvas(canvas, {
      photos,
      layout,
      frameColorId,
      frameBackdropId,
      customBackdropUrl,
      filterId,
      monochrome,
      monochromeIntensity,
      adjustments,
      caption,
      captionFontId,
      captionColorId,
      customCaptionColor,
      dateText,
      showDate,
      showLogo,
      logoColorId,
      customLogoColor,
      captionPosition,
      datePosition,
    })
      .catch(() => {
        // Keep previous rendered canvas on transient errors
      })
      .finally(() => {
        if (!cancelled) setRendering(false);
      });

    return () => {
      cancelled = true;
    };
  }, [
    photos,
    layout,
    frameColorId,
    frameBackdropId,
    customBackdropUrl,
    filterId,
    monochrome,
    monochromeIntensity,
    adjustments,
    caption,
    captionFontId,
    captionColorId,
    customCaptionColor,
    dateText,
    showDate,
    showLogo,
    logoColorId,
    customLogoColor,
    captionPosition,
    datePosition,
  ]);

  // Tap-to-swap handler (great for mobile touch AND desktop clicks)
  const handleSlotTap = (idx: number) => {
    if (isBusy) return;
    if (selectedSwapIdx === null) {
      setSelectedSwapIdx(idx);
      return;
    }
    if (selectedSwapIdx === idx) {
      setSelectedSwapIdx(null);
      return;
    }
    onSwapCuts(selectedSwapIdx, idx);
    setSelectedSwapIdx(null);
  };

  const handleDragStart = (idx: number) => {
    setDraggedIdx(idx);
    setSelectedSwapIdx(null);
  };

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>, idx: number) => {
    e.preventDefault();
    if (dragOverIdx !== idx) setDragOverIdx(idx);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>, targetIdx: number) => {
    e.preventDefault();
    if (draggedIdx !== null && draggedIdx !== targetIdx) {
      onSwapCuts(draggedIdx, targetIdx);
    }
    setDraggedIdx(null);
    setDragOverIdx(null);
  };

  const handleDragEnd = () => {
    setDraggedIdx(null);
    setDragOverIdx(null);
  };

  return (
    <div className="flex flex-col gap-5">
      {/* Composite result preview + dedicated B&W toggle button beside it */}
      <div className="relative flex flex-col items-center justify-center rounded-2xl bg-[radial-gradient(circle_at_top,_rgba(44,44,52,0.58),_rgba(8,8,10,0.98))] p-4 sm:p-6 ring-1 ring-white/10">
        <div className="flex flex-col sm:flex-row items-center justify-center gap-4 sm:gap-5 w-full">
          <div
            onTouchStart={handlePreviewTouchStart}
            onTouchMove={handlePreviewTouchMove}
            onTouchEnd={handlePreviewTouchEnd}
            onPointerDown={(e) => {
              if (!e.isPrimary || pinchStateRef.current) return;
              const pt = getNormalizedCoords(e.clientX, e.clientY);
              const nearText = pt ? pickNearTextTarget(pt) : null;
              if (nearText) {
                textDragStartRef.current = { x: e.clientX, y: e.clientY, target: nearText };
                cutPanStateRef.current = null;
                return;
              }
              const hitIdx = hitTestSlot(e.clientX, e.clientY);
              if (hitIdx !== null && photos[hitIdx]) {
                setActiveCutIdx(hitIdx);
                const rect = canvasRef.current?.getBoundingClientRect();
                const s = slotRects[hitIdx];
                if (rect && onChangeCutFraming) {
                  cutPanStateRef.current = {
                    slotIdx: hitIdx,
                    startX: e.clientX,
                    startY: e.clientY,
                    slotPxW: Math.max(1, (s.w / dims.width) * rect.width),
                    slotPxH: Math.max(1, (s.h / dims.height) * rect.height),
                    startFraming: photos[hitIdx]?.framing ?? DEFAULT_FRAMING,
                  };
                }
              }
            }}
            onPointerMove={(e) => {
              if (pinchStateRef.current) return;
              if (textDragStartRef.current && e.buttons === 1) {
                const dist = Math.hypot(
                  e.clientX - textDragStartRef.current.x,
                  e.clientY - textDragStartRef.current.y
                );
                if (dist >= 5) {
                  const pt = getNormalizedCoords(e.clientX, e.clientY);
                  if (pt) applyDraggedPosition(textDragStartRef.current.target, pt);
                }
                return;
              }
              if (cutPanStateRef.current && onChangeCutFraming && e.buttons === 1) {
                const st = cutPanStateRef.current;
                const dx = e.clientX - st.startX;
                const dy = e.clientY - st.startY;
                if (Math.hypot(dx, dy) >= 4) {
                  onChangeCutFraming(st.slotIdx, {
                    scale: st.startFraming.scale,
                    offsetX: st.startFraming.offsetX + dx / st.slotPxW,
                    offsetY: st.startFraming.offsetY + dy / st.slotPxH,
                  });
                }
              }
            }}
            onPointerUp={() => {
              textDragStartRef.current = null;
              cutPanStateRef.current = null;
            }}
            className={cn(
              "relative overflow-hidden transition-opacity duration-300 shadow-[0_24px_58px_-12px_rgba(0,0,0,0.9)]",
              (canDragText || Boolean(onChangeCutFraming)) && "cursor-move",
              layout === "strip"
                ? "w-full max-w-[205px]"
                : layout === "grid3x3"
                  ? "w-full max-w-[290px]"
                  : "w-full max-w-[280px]",
              rendering && "opacity-90"
            )}
            style={{
              aspectRatio: `${dims.width} / ${dims.height}`,
              touchAction: "none",
            }}
          >
            <canvas
              ref={canvasRef}
              className="block h-full w-full"
              aria-label="포토부스 완성 이미지 미리보기"
            />
          </div>

          {/* ONLY Black & White toggle button + intensity slider beside result photo */}
          <div className="flex flex-col items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={onToggleMonochrome}
              aria-pressed={monochrome}
              className={cn(
                "flex sm:flex-col items-center justify-center gap-2 shrink-0 rounded-2xl border px-5 py-2.5 sm:px-3.5 sm:py-4 text-xs font-semibold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white",
                monochrome
                  ? "border-white bg-white text-zinc-950 shadow-[0_0_24px_rgba(255,255,255,0.3)]"
                  : "border-white/20 bg-zinc-900/90 text-zinc-200 hover:border-white/45 hover:bg-zinc-800"
              )}
            >
              <Contrast className="size-4.5" />
              <span>흑백</span>
            </button>
            {monochrome && (
              <div className="flex flex-col items-center gap-1 rounded-xl border border-white/15 bg-zinc-900/90 px-3 py-2 w-28 sm:w-20">
                <div className="flex w-full items-center justify-between text-[10px] font-medium text-zinc-300">
                  <span>강도</span>
                  <span className="tabular-nums text-white">{monochromeIntensity}%</span>
                </div>
                <input
                  type="range"
                  min={10}
                  max={100}
                  step={5}
                  value={monochromeIntensity}
                  onChange={(e) => onChangeMonochromeIntensity(Number(e.target.value))}
                  aria-label="흑백 강도"
                  className="h-1.5 w-full cursor-pointer accent-white"
                />
              </div>
            )}
          </div>
        </div>
        {/* Desktop/laptop per-cut framing +/- controls (mobile uses 2-finger pinch directly on frame) */}
        {onChangeCutFraming && activeCutPhoto && (
          <div className="mt-3 hidden sm:flex items-center gap-1 rounded-full border border-white/15 bg-zinc-900/90 px-2 py-0.5 text-[11px] text-zinc-200">
            <span className="px-1.5 text-[10px] font-medium text-zinc-400">
              {safeActiveCutIdx + 1}번 컷
            </span>
            <button
              type="button"
              onClick={() => handleCutZoomStep(-0.2)}
              disabled={activeCutFraming.scale <= MIN_FRAMING_SCALE}
              aria-label="사진 축소"
              className="flex size-6 items-center justify-center rounded-full hover:bg-white/10 disabled:opacity-35"
            >
              <ZoomOut className="size-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onChangeCutFraming(safeActiveCutIdx, null)}
              aria-label="배율 초기화"
              className="min-w-[36px] text-center font-mono text-[11px] tabular-nums hover:text-white"
            >
              {activeCutFraming.scale.toFixed(1)}x
            </button>
            <button
              type="button"
              onClick={() => handleCutZoomStep(0.2)}
              disabled={activeCutFraming.scale >= MAX_FRAMING_SCALE}
              aria-label="사진 확대"
              className="flex size-6 items-center justify-center rounded-full hover:bg-white/10 disabled:opacity-35"
            >
              <ZoomIn className="size-3.5" />
            </button>
          </div>
        )}
      </div>

      {/* Cut reorder (drag or tap to swap) + individual retake tray */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-medium text-zinc-300">
            <ArrowLeftRight className="size-3.5 text-zinc-400" />
            <span>
              {selectedSwapIdx !== null
                ? `${selectedSwapIdx + 1}번 컷과 바꿀 위치를 선택하세요`
                : "드래그하여 순서 변경"}
            </span>
          </div>
          {selectedSwapIdx !== null && (
            <button
              type="button"
              onClick={() => setSelectedSwapIdx(null)}
              className="text-[11px] font-medium text-zinc-400 underline underline-offset-2 hover:text-white"
            >
              취소
            </button>
          )}
        </div>

        <div
          className={cn(
            "mx-auto grid gap-1.5",
            totalCuts === 2
              ? "max-w-[220px] grid-cols-2"
              : totalCuts === 3 || totalCuts === 9
                ? "max-w-[330px] grid-cols-3"
                : "max-w-[440px] grid-cols-4"
          )}
        >
          {Array.from({ length: totalCuts }).map((_, idx) => {
            const photo = photos[idx];
            const isSelected = selectedSwapIdx === idx;
            const isDragTarget = dragOverIdx === idx && draggedIdx !== idx;

            return (
              <div
                key={idx}
                draggable={Boolean(photo) && !isBusy}
                onDragStart={() => handleDragStart(idx)}
                onDragOver={(e) => handleDragOver(e, idx)}
                onDragLeave={() => {
                  if (dragOverIdx === idx) setDragOverIdx(null);
                }}
                onDrop={(e) => handleDrop(e, idx)}
                onDragEnd={handleDragEnd}
                className={cn(
                  "flex flex-col overflow-hidden rounded-xl border bg-zinc-900/90 transition-all",
                  isSelected
                    ? "border-white ring-2 ring-white shadow-[0_0_18px_rgba(255,255,255,0.3)] scale-[1.03]"
                    : isDragTarget
                      ? "border-emerald-400 ring-2 ring-emerald-400/50 scale-[1.03]"
                      : "border-white/12 hover:border-white/30",
                  photo && "cursor-grab active:cursor-grabbing"
                )}
              >
                <button
                  type="button"
                  onClick={() => handleSlotTap(idx)}
                  aria-label={`${idx + 1}번 컷 위치 바꾸기`}
                  aria-pressed={isSelected}
                  className="relative aspect-[4/3] w-full overflow-hidden bg-zinc-800/80 focus-visible:outline-none"
                >
                  {photo ? (
                    <FilteredThumb
                      photo={photo}
                      filterId={filterId}
                      monochrome={monochrome}
                      monochromeIntensity={monochromeIntensity}
                      adjustments={adjustments}
                      index={idx}
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-xs font-semibold text-zinc-500">
                      0{idx + 1}
                    </div>
                  )}
                  <span
                    className={cn(
                      "absolute top-1 left-1 rounded-md px-1.5 py-0.5 text-[10px] font-semibold backdrop-blur-xs",
                      isSelected ? "bg-white text-zinc-950" : "bg-black/65 text-white"
                    )}
                  >
                    {idx + 1}
                  </span>
                  {photo && !isDefaultFraming(photo.framing) && (
                    <span className="absolute top-1 right-1 rounded-md bg-emerald-500/85 px-1 py-0.5 text-[9px] font-semibold text-white">
                      편집됨
                    </span>
                  )}
                </button>

                <Button
                  type="button"
                  variant="ghost"
                  size="xs"
                  disabled={isBusy}
                  onClick={() => onRetakeCut(idx)}
                  className="h-6 w-full rounded-none border-t border-white/10 px-1 text-[10px] font-medium gap-0.5 text-zinc-200 hover:bg-white/10 hover:text-white"
                >
                  <RotateCcw className="size-2.5" />
                  다시 찍기
                </Button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
