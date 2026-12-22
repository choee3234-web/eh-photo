"use client";

import * as React from "react";
import { ArrowLeftRight, Move } from "lucide-react";
import { cn } from "cn";

import {
  getCompositeDimensions,
  getDefaultTextPositions,
  getSlotRects,
  type NormalizedPoint,
  renderCompositeToCanvas,
} from "@/lib/canvas-renderer";
import {
  type BackdropId,
  type CaptionColorId,
  type CaptionFontId,
  type CapturedPhoto,
  clampFraming,
  DEFAULT_FRAMING,
  type DesignFrameId,
  type FilterId,
  type FrameColorId,
  getCutCount,
  isDefaultFraming,
  type LayoutType,
  MAX_FRAMING_SCALE,
  MIN_FRAMING_SCALE,
  type PhotoAdjustments,
  type PhotoFraming,
} from "@/lib/photobooth";

type PreviewEditMode = "swap" | "pan";

interface FramePreviewProps {
  photos: (CapturedPhoto | null)[];
  layout: LayoutType;
  frameColorId: FrameColorId;
  frameBackdropId: BackdropId | null;
  customBackdropUrl: string | null;
  designFrameId?: DesignFrameId | null;
  filterId: FilterId;
  monochrome: boolean;
  monochromeIntensity: number;
  adjustments?: PhotoAdjustments;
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

export function FramePreview({
  photos,
  layout,
  frameColorId,
  frameBackdropId,
  customBackdropUrl,
  designFrameId = null,
  filterId,
  monochrome,
  monochromeIntensity,
  adjustments,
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

  // Direct on-frame editing state (no separate scrolling thumbnail grid needed)
  const [editMode, setEditMode] = React.useState<PreviewEditMode>("swap");
  const [activeCutIdx, setActiveCutIdx] = React.useState<number>(0);
  const [selectedSwapIdx, setSelectedSwapIdx] = React.useState<number | null>(null);
  const [dragSourceIdx, setDragSourceIdx] = React.useState<number | null>(null);
  const [dragTargetIdx, setDragTargetIdx] = React.useState<number | null>(null);
  const [isDraggingCut, setIsDraggingCut] = React.useState(false);
  const [hoveredCutIdx, setHoveredCutIdx] = React.useState<number | null>(null);
  const [touchedCutIdx, setTouchedCutIdx] = React.useState<number | null>(null);
  const frameWrapperRef = React.useRef<HTMLDivElement | null>(null);

  const dims = getCompositeDimensions(layout);
  const totalCuts = getCutCount(layout);
  const slotRects = getSlotRects(layout, dims);
  const safeActiveCutIdx = activeCutIdx < totalCuts ? activeCutIdx : 0;

  // Cache natural aspect ratios of captured photos for accurate framing clamp
  const photoAspectsRef = React.useRef<Map<string, number>>(new Map());
  React.useEffect(() => {
    let active = true;
    for (const photo of photos) {
      if (!photo || photoAspectsRef.current.has(photo.rawDataUrl)) continue;
      const img = new Image();
      img.onload = () => {
        if (!active) return;
        const w = img.naturalWidth || img.width;
        const h = img.naturalHeight || img.height;
        if (w > 0 && h > 0) {
          photoAspectsRef.current.set(photo.rawDataUrl, w / h);
        }
      };
      img.src = photo.rawDataUrl;
    }
    return () => {
      active = false;
    };
  }, [photos]);

  // Pointer gesture tracking refs
  const pinchStateRef = React.useRef<{
    slotIdx: number;
    startDist: number;
    startMidX: number;
    startMidY: number;
    slotCenterX: number;
    slotCenterY: number;
    slotPxW: number;
    slotPxH: number;
    startFraming: PhotoFraming;
  } | null>(null);
  const cutSwapDragRef = React.useRef<{
    slotIdx: number;
    startX: number;
    startY: number;
    moved: boolean;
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

  const getClampedFramingForSlot = React.useCallback(
    (slotIdx: number, framing: PhotoFraming): PhotoFraming => {
      const slot = slotRects[slotIdx];
      const slotAspect = slot && slot.h > 0 ? slot.w / slot.h : 1;
      const photo = photos[slotIdx];
      const srcAspect = photo ? (photoAspectsRef.current.get(photo.rawDataUrl) ?? slotAspect) : slotAspect;
      return clampFraming(framing, srcAspect, slotAspect);
    },
    [photos, slotRects]
  );

  const emitCutFraming = React.useCallback(
    (slotIdx: number, next: PhotoFraming) => {
      if (!onChangeCutFraming) return;
      const clamped = getClampedFramingForSlot(slotIdx, next);
      onChangeCutFraming(slotIdx, isDefaultFraming(clamped) ? null : clamped);
    },
    [getClampedFramingForSlot, onChangeCutFraming]
  );

  const handleCutZoomStep = React.useCallback(
    (delta: number, targetIdx?: number) => {
      if (!onChangeCutFraming) return;
      const idx = targetIdx !== undefined ? targetIdx : safeActiveCutIdx;
      const photo = photos[idx];
      if (!photo) return;
      const current = getClampedFramingForSlot(idx, photo.framing ?? DEFAULT_FRAMING);
      const nextScale = clampScale(current.scale + delta);
      const scaleRatio = nextScale / current.scale;
      const next = getClampedFramingForSlot(idx, {
        scale: nextScale,
        offsetX: current.offsetX * scaleRatio,
        offsetY: current.offsetY * scaleRatio,
      });
      if (isDefaultFraming(next)) {
        onChangeCutFraming(idx, null);
      } else {
        setEditMode("pan");
        setSelectedSwapIdx(null);
        onChangeCutFraming(idx, next);
      }
    },
    [getClampedFramingForSlot, onChangeCutFraming, photos, safeActiveCutIdx]
  );

  // Keyboard +/- zoom for laptop/desktop (ignores typing inside caption/input fields)
  React.useEffect(() => {
    if (!onChangeCutFraming) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.ctrlKey || e.metaKey || e.altKey) return;

      const idx = hoveredCutIdx ?? safeActiveCutIdx;
      if (e.key === "+" || e.key === "=" || e.code === "NumpadAdd") {
        e.preventDefault();
        handleCutZoomStep(0.2, idx);
      } else if (e.key === "-" || e.key === "_" || e.code === "NumpadSubtract") {
        e.preventDefault();
        handleCutZoomStep(-0.2, idx);
      } else if (e.key === "0") {
        onChangeCutFraming(idx, null);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onChangeCutFraming, handleCutZoomStep, hoveredCutIdx, safeActiveCutIdx]);

  // Clear touched-cut overlay when tapping outside the result frame on mobile
  React.useEffect(() => {
    if (touchedCutIdx === null) return;
    const handleOutsidePointerDown = (e: PointerEvent) => {
      if (frameWrapperRef.current && !frameWrapperRef.current.contains(e.target as Node)) {
        setTouchedCutIdx(null);
      }
    };
    document.addEventListener("pointerdown", handleOutsidePointerDown);
    return () => document.removeEventListener("pointerdown", handleOutsidePointerDown);
  }, [touchedCutIdx]);

  const handlePreviewTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (!onChangeCutFraming) return;
    if (e.touches.length === 2) {
      const t0 = e.touches[0];
      const t1 = e.touches[1];
      const midX = (t0.clientX + t1.clientX) / 2;
      const midY = (t0.clientY + t1.clientY) / 2;
      const hitIdx =
        hitTestSlot(midX, midY) ??
        hitTestSlot(t0.clientX, t0.clientY) ??
        hitTestSlot(t1.clientX, t1.clientY) ??
        safeActiveCutIdx;
      const targetPhoto = photos[hitIdx];
      const canvasRect = canvasRef.current?.getBoundingClientRect();
      const s = slotRects[hitIdx];
      if (!targetPhoto || !canvasRect || !s || canvasRect.width <= 0 || canvasRect.height <= 0) {
        return;
      }
      setActiveCutIdx(hitIdx);
      const slotPxW = Math.max(1, (s.w / dims.width) * canvasRect.width);
      const slotPxH = Math.max(1, (s.h / dims.height) * canvasRect.height);
      const slotCenterX = canvasRect.left + (s.x / dims.width) * canvasRect.width + slotPxW / 2;
      const slotCenterY = canvasRect.top + (s.y / dims.height) * canvasRect.height + slotPxH / 2;
      const dx = t0.clientX - t1.clientX;
      const dy = t0.clientY - t1.clientY;
      pinchStateRef.current = {
        slotIdx: hitIdx,
        startDist: Math.max(10, Math.hypot(dx, dy)),
        startMidX: midX,
        startMidY: midY,
        slotCenterX,
        slotCenterY,
        slotPxW,
        slotPxH,
        startFraming: getClampedFramingForSlot(hitIdx, targetPhoto.framing ?? DEFAULT_FRAMING),
      };
      cutSwapDragRef.current = null;
      cutPanStateRef.current = null;
      textDragStartRef.current = null;
      setIsDraggingCut(false);
      setDragSourceIdx(null);
      setDragTargetIdx(null);
      setSelectedSwapIdx(null);
      setTouchedCutIdx(null);
    }
  };

  const handlePreviewTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (!onChangeCutFraming) return;
    if (e.touches.length === 2 && pinchStateRef.current) {
      const t0 = e.touches[0];
      const t1 = e.touches[1];
      const dx = t0.clientX - t1.clientX;
      const dy = t0.clientY - t1.clientY;
      const dist = Math.hypot(dx, dy);
      const midX = (t0.clientX + t1.clientX) / 2;
      const midY = (t0.clientY + t1.clientY) / 2;
      const {
        slotIdx,
        startDist,
        startMidX,
        startMidY,
        slotCenterX,
        slotCenterY,
        slotPxW,
        slotPxH,
        startFraming,
      } = pinchStateRef.current;

      const nextScale = clampScale((dist / startDist) * startFraming.scale);
      const scaleRatio = nextScale / startFraming.scale;
      const u0 = (startMidX - slotCenterX) / slotPxW;
      const v0 = (startMidY - slotCenterY) / slotPxH;
      const u1 = (midX - slotCenterX) / slotPxW;
      const v1 = (midY - slotCenterY) / slotPxH;

      emitCutFraming(slotIdx, {
        scale: nextScale,
        offsetX: u1 - (u0 - startFraming.offsetX) * scaleRatio,
        offsetY: v1 - (v0 - startFraming.offsetY) * scaleRatio,
      });
    }
  };

  const handlePreviewTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length < 2) {
      pinchStateRef.current = null;
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!e.isPrimary || pinchStateRef.current || isBusy) return;
    // Ignore clicks on overlay buttons inside the frame (e.g. corner retake icon)
    if ((e.target as HTMLElement).closest("button")) return;

    const pt = getNormalizedCoords(e.clientX, e.clientY);
    const nearText = pt ? pickNearTextTarget(pt) : null;
    if (nearText) {
      textDragStartRef.current = { x: e.clientX, y: e.clientY, target: nearText };
      cutSwapDragRef.current = null;
      cutPanStateRef.current = null;
      e.currentTarget.setPointerCapture(e.pointerId);
      return;
    }

    const hitIdx = hitTestSlot(e.clientX, e.clientY);
    if (hitIdx === null) {
      setTouchedCutIdx(null);
      return;
    }

    setActiveCutIdx(hitIdx);
    if (e.pointerType === "touch") {
      setTouchedCutIdx(hitIdx);
    }

    if (editMode === "pan" && onChangeCutFraming && photos[hitIdx]) {
      const rect = canvasRef.current?.getBoundingClientRect();
      const s = slotRects[hitIdx];
      if (rect) {
        cutPanStateRef.current = {
          slotIdx: hitIdx,
          startX: e.clientX,
          startY: e.clientY,
          slotPxW: Math.max(1, (s.w / dims.width) * rect.width),
          slotPxH: Math.max(1, (s.h / dims.height) * rect.height),
          startFraming: getClampedFramingForSlot(hitIdx, photos[hitIdx]?.framing ?? DEFAULT_FRAMING),
        };
        e.currentTarget.setPointerCapture(e.pointerId);
      }
      return;
    }

    // Default: Direct on-frame drag-and-drop / tap-to-swap
    cutSwapDragRef.current = {
      slotIdx: hitIdx,
      startX: e.clientX,
      startY: e.clientY,
      moved: false,
    };
    setDragSourceIdx(hitIdx);
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pinchStateRef.current) return;

    // Update hover cut highlight when idle (desktop mouse only)
    if (!textDragStartRef.current && !cutPanStateRef.current && !cutSwapDragRef.current) {
      if (e.pointerType === "mouse") {
        setHoveredCutIdx(hitTestSlot(e.clientX, e.clientY));
      }
      return;
    }

    if (textDragStartRef.current) {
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

    if (cutPanStateRef.current && onChangeCutFraming) {
      const st = cutPanStateRef.current;
      const dx = e.clientX - st.startX;
      const dy = e.clientY - st.startY;
      if (Math.hypot(dx, dy) >= 4) {
        emitCutFraming(st.slotIdx, {
          scale: st.startFraming.scale,
          offsetX: st.startFraming.offsetX + dx / st.slotPxW,
          offsetY: st.startFraming.offsetY + dy / st.slotPxH,
        });
      }
      return;
    }

    if (cutSwapDragRef.current) {
      const st = cutSwapDragRef.current;
      const dist = Math.hypot(e.clientX - st.startX, e.clientY - st.startY);
      if (dist >= 8) {
        st.moved = true;
        if (!isDraggingCut) {
          setIsDraggingCut(true);
          setSelectedSwapIdx(null);
        }
        const overIdx = hitTestSlot(e.clientX, e.clientY);
        setDragTargetIdx(overIdx !== null && overIdx !== st.slotIdx ? overIdx : null);
      }
    }
  };

  const finishPointerInteraction = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }

    if (cutSwapDragRef.current) {
      const st = cutSwapDragRef.current;
      if (st.moved) {
        const dropIdx = hitTestSlot(e.clientX, e.clientY);
        if (dropIdx !== null && dropIdx !== st.slotIdx) {
          onSwapCuts(st.slotIdx, dropIdx);
          setActiveCutIdx(dropIdx);
        }
      } else if (e.pointerType !== "touch") {
        // Simple click on a slot toggles click-to-swap (mouse/desktop only; touch uses drag-only)
        if (selectedSwapIdx === null) {
          setSelectedSwapIdx(st.slotIdx);
        } else if (selectedSwapIdx === st.slotIdx) {
          setSelectedSwapIdx(null);
        } else {
          onSwapCuts(selectedSwapIdx, st.slotIdx);
          setActiveCutIdx(st.slotIdx);
          setSelectedSwapIdx(null);
        }
      }
    }

    textDragStartRef.current = null;
    cutPanStateRef.current = null;
    cutSwapDragRef.current = null;
    setIsDraggingCut(false);
    setDragSourceIdx(null);
    setDragTargetIdx(null);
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
      designFrameId,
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
    designFrameId,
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

  return (
    <div className="flex flex-col gap-4">
      {/* Composite result preview with DIRECT drag/tap swap & corner retake right on the frame */}
      <div className="relative flex flex-col items-center justify-center rounded-2xl bg-[radial-gradient(circle_at_top,_rgba(44,44,52,0.58),_rgba(8,8,10,0.98))] p-4 sm:p-6 ring-1 ring-white/10">
        <div className="flex flex-col sm:flex-row items-center justify-center gap-4 sm:gap-5 w-full">
          {/* Interactive result frame canvas */}
          <div
            ref={frameWrapperRef}
            onTouchStart={handlePreviewTouchStart}
            onTouchMove={handlePreviewTouchMove}
            onTouchEnd={handlePreviewTouchEnd}
            onTouchCancel={handlePreviewTouchEnd}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={finishPointerInteraction}
            onPointerCancel={finishPointerInteraction}
            onPointerLeave={() => {
              if (!isDraggingCut) setHoveredCutIdx(null);
            }}
            className={cn(
              "relative overflow-hidden transition-opacity duration-300 shadow-[0_24px_58px_-12px_rgba(0,0,0,0.9)] select-none",
              editMode === "swap"
                ? isDraggingCut
                  ? "cursor-grabbing"
                  : "cursor-grab"
                : "cursor-move",
              layout === "strip"
                ? "w-full max-w-[215px]"
                : layout === "grid3x3"
                  ? "w-full max-w-[330px]"
                  : "w-full max-w-[310px]",
              rendering && "opacity-95"
            )}
            style={{
              aspectRatio: `${dims.width} / ${dims.height}`,
              touchAction: "none",
            }}
          >
            <canvas
              ref={canvasRef}
              className="block h-full w-full pointer-events-none"
              aria-label="포토부스 완성 이미지 미리보기 (직접 드래그하여 순서 변경)"
            />

            {/* Interactive slot overlay: ONLY shows semi-transparent '다시 찍기' on hover (PC) or touch (mobile) */}
            {slotRects.map((rect, idx) => {
              const isSelectedForSwap = selectedSwapIdx === idx;
              const isDragSource = isDraggingCut && dragSourceIdx === idx;
              const isDragTarget = isDraggingCut && dragTargetIdx === idx;
              const showRetakeLabel =
                !isDraggingCut &&
                !isBusy &&
                (hoveredCutIdx === idx || touchedCutIdx === idx);

              return (
                <div
                  key={idx}
                  style={{
                    left: `${(rect.x / dims.width) * 100}%`,
                    top: `${(rect.y / dims.height) * 100}%`,
                    width: `${(rect.w / dims.width) * 100}%`,
                    height: `${(rect.h / dims.height) * 100}%`,
                  }}
                  className={cn(
                    "pointer-events-none absolute transition-all duration-150",
                    isDragTarget
                      ? "bg-emerald-400/25 ring-2 ring-inset ring-emerald-400"
                      : isDragSource
                        ? "bg-white/20 ring-2 ring-inset ring-white"
                        : isSelectedForSwap
                          ? "bg-white/10 ring-2 ring-inset ring-white/90"
                          : ""
                  )}
                >
                  {showRetakeLabel && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setTouchedCutIdx(null);
                        onRetakeCut(idx);
                      }}
                      className="pointer-events-auto absolute inset-x-0 top-0 flex items-center justify-center bg-black/45 py-1.5 text-[11px] font-medium tracking-wide text-white/95 backdrop-blur-[2px] transition-colors hover:bg-black/65"
                    >
                      다시 찍기
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Mode switch: mouse/trackpad devices only; touch/mobile devices show compact hint */}
        {onChangeCutFraming && (
          <>
            <div className="mouse-only-flex mt-4 items-center justify-center">
              <div className="inline-flex items-center rounded-full border border-white/15 bg-zinc-900/90 p-0.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => {
                    setEditMode("swap");
                    setSelectedSwapIdx(null);
                  }}
                  aria-pressed={editMode === "swap"}
                  className={cn(
                    "flex items-center gap-1 rounded-full px-3 py-1 font-semibold transition-all",
                    editMode === "swap"
                      ? "bg-white text-zinc-950"
                      : "text-zinc-300 hover:text-white"
                  )}
                >
                  <ArrowLeftRight className="size-3" />
                  순서 변경
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEditMode("pan");
                    setSelectedSwapIdx(null);
                  }}
                  aria-pressed={editMode === "pan"}
                  className={cn(
                    "flex items-center gap-1 rounded-full px-3 py-1 font-semibold transition-all",
                    editMode === "pan"
                      ? "bg-white text-zinc-950"
                      : "text-zinc-300 hover:text-white"
                  )}
                >
                  <Move className="size-3" />
                  위치/확대
                </button>
              </div>
            </div>
            <p className="touch-only-block mt-3 text-center text-[11px] tracking-tight text-zinc-400">
              드래그하여 사진 순서 변경 및 터치하여 크기 조정 가능
            </p>
          </>
        )}
      </div>
    </div>
  );
}
