"use client";

import * as React from "react";
import { Contrast, RotateCcw, Sparkles } from "lucide-react";
import { cn } from "cn";

import { Button } from "@/components/ui/button";
import { getCompositeDimensions, renderCompositeToCanvas } from "@/lib/canvas-renderer";
import { drawFilteredMedia } from "@/lib/filters";
import {
  type BackdropId,
  type CapturedPhoto,
  type FilterId,
  type FrameColorId,
  getCutCount,
  type LayoutType,
} from "@/lib/photobooth";

interface FramePreviewProps {
  photos: (CapturedPhoto | null)[];
  layout: LayoutType;
  frameColorId: FrameColorId;
  frameBackdropId: BackdropId | null;
  customBackdropUrl: string | null;
  filterId: FilterId;
  isBwActive: boolean;
  onToggleBw: () => void;
  caption: string;
  dateText: string;
  showDate: boolean;
  onRetakeCut: (index: number) => void;
  isBusy: boolean;
  retakeTargetIndex: number | null;
}

interface FilteredThumbProps {
  photo: CapturedPhoto;
  filterId: FilterId;
  index: number;
}

function FilteredThumb({ photo, filterId, index }: FilteredThumbProps) {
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
        mirrored: false,
        sourceWidth: img.naturalWidth || img.width,
        sourceHeight: img.naturalHeight || img.height,
      });
    };
    img.src = photo.rawDataUrl;

    return () => {
      active = false;
    };
  }, [photo.rawDataUrl, filterId]);

  return (
    <canvas
      ref={thumbRef}
      width={320}
      height={240}
      aria-label={`${index + 1}번 촬영 컷`}
      className="h-full w-full object-cover"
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
  isBwActive,
  onToggleBw,
  caption,
  dateText,
  showDate,
  onRetakeCut,
  isBusy,
  retakeTargetIndex,
}: FramePreviewProps) {
  const canvasRef = React.useRef<HTMLCanvasElement | null>(null);
  const [rendering, setRendering] = React.useState(false);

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
      caption,
      dateText,
      showDate,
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
    caption,
    dateText,
    showDate,
  ]);

  const dims = getCompositeDimensions(layout);
  const totalCuts = getCutCount(layout);
  const capturedCount = photos.slice(0, totalCuts).filter(Boolean).length;
  const layoutLabel =
    layout === "strip" ? "1×4 스트립" : layout === "grid" ? "2×2 바둑판" : "3×3 바둑판";

  return (
    <div className="flex flex-col gap-5">
      {/* Live composite preview with dedicated B&W toggle button placed directly beside the result photo */}
      <div className="flex flex-col items-center justify-center rounded-2xl bg-[radial-gradient(circle_at_top,_rgba(50,50,58,0.65),_rgba(10,10,12,0.96))] p-4 sm:p-5 ring-1 ring-white/10">
        <div className="flex flex-col sm:flex-row items-center justify-center gap-4 w-full">
          {/* Composite Frame Canvas */}
          <div
            className={cn(
              "relative overflow-hidden transition-all duration-300 shadow-[0_22px_55px_-12px_rgba(0,0,0,0.85)]",
              layout === "strip"
                ? "w-full max-w-[195px]"
                : layout === "grid3x3"
                  ? "w-full max-w-[270px]"
                  : "w-full max-w-[265px]",
              rendering && "opacity-90"
            )}
            style={{ aspectRatio: `${dims.width} / ${dims.height}` }}
          >
            <canvas
              ref={canvasRef}
              className="block h-full w-full"
              aria-label="포토부스 프레임 미리보기"
            />
          </div>

          {/* Side-mounted B&W Toggle Button beside the result image */}
          <div className="flex sm:flex-col items-center justify-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onToggleBw}
              aria-pressed={isBwActive}
              className={cn(
                "flex sm:flex-col items-center justify-center gap-2 rounded-2xl border px-4 py-2.5 sm:px-3 sm:py-4 text-xs font-semibold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white",
                isBwActive
                  ? "border-white bg-white text-zinc-950 shadow-[0_0_24px_rgba(255,255,255,0.3)]"
                  : "border-white/20 bg-zinc-900/90 text-zinc-200 hover:border-white/45 hover:bg-zinc-800"
              )}
            >
              <Contrast className="size-4.5" />
              <span className="whitespace-nowrap sm:text-center leading-tight">
                {isBwActive ? "흑백 ON" : "흑백 전환"}
              </span>
            </button>
            <span className="text-[10px] text-zinc-400 text-center leading-snug max-w-[84px]">
              {isBwActive ? "흑백으로 저장됩니다" : "컬러로 저장됩니다"}
            </span>
          </div>
        </div>

        <div className="mt-4 flex items-center gap-1.5 text-xs text-zinc-400">
          <Sparkles className="size-3.5 text-amber-400" />
          <span>
            {layoutLabel} · {dims.width}×{dims.height}px 고해상도 PNG
          </span>
        </div>
      </div>

      {/* Individual cut thumbnail tray with clear '다시 찍기' buttons */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-semibold tracking-wide text-zinc-400">
            촬영된 컷 ({capturedCount}/{totalCuts})
          </h3>
          {capturedCount > 0 && (
            <span className="text-xs text-zinc-500">원하는 컷만 다시 찍기</span>
          )}
        </div>

        <div
          className={cn(
            "grid gap-2",
            totalCuts === 9 ? "grid-cols-3" : "grid-cols-2 sm:grid-cols-4"
          )}
        >
          {Array.from({ length: totalCuts }).map((_, idx) => {
            const photo = photos[idx];
            const isRetakingThis = retakeTargetIndex === idx;

            return (
              <div
                key={idx}
                className={cn(
                  "flex flex-col overflow-hidden rounded-xl border bg-zinc-900/90 transition-all",
                  isRetakingThis
                    ? "border-rose-400 ring-2 ring-rose-400/30"
                    : "border-white/10"
                )}
              >
                <div className="relative aspect-[4/3] w-full overflow-hidden bg-zinc-800/80">
                  {photo ? (
                    <FilteredThumb photo={photo} filterId={filterId} index={idx} />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-xs font-semibold text-zinc-500">
                      0{idx + 1}
                    </div>
                  )}
                  <span className="absolute top-1 left-1 rounded-md bg-black/65 px-1.5 py-0.5 text-[10px] font-semibold text-white backdrop-blur-xs">
                    {idx + 1}컷
                  </span>
                </div>

                <Button
                  type="button"
                  variant={photo ? "ghost" : "secondary"}
                  size="xs"
                  disabled={isBusy}
                  onClick={() => onRetakeCut(idx)}
                  className="h-7 w-full rounded-none border-t border-white/10 text-[11px] font-medium gap-1 text-zinc-200 hover:bg-white/10 hover:text-white"
                >
                  <RotateCcw className="size-3" />
                  {photo ? "다시 찍기" : "이 컷 찍기"}
                </Button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
