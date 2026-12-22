"use client";

import * as React from "react";
import { cn } from "cn";

import { FooterCredit } from "@/components/FooterCredit";
import { Button } from "@/components/ui/button";
import { BRAND_LOGO_URL, LAYOUT_OPTIONS, type LayoutType } from "@/lib/photobooth";

interface LayoutSelectScreenProps {
  selectedLayout: LayoutType;
  onSelectChange: (layout: LayoutType) => void;
  onStartShooting: () => void;
}

function FrameLogoMark({ className }: { className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={BRAND_LOGO_URL}
      alt=""
      aria-hidden="true"
      draggable={false}
      className={cn(
        "pointer-events-none select-none object-contain brightness-0 invert rotate-[24deg] opacity-90",
        className
      )}
    />
  );
}

/**
 * 6 minimalist black photo-booth frame cutouts with white photo windows and brand logo,
 * matching the user's 2x3 reference layout.
 */
function MinimalFrameCutout({ layout, active }: { layout: LayoutType; active: boolean }) {
  const frameClasses = cn(
    "relative flex flex-col bg-black border transition-all duration-200",
    active
      ? "border-white shadow-[0_0_28px_rgba(255,255,255,0.28)] scale-[1.04]"
      : "border-white/30 opacity-85 group-hover:opacity-100 group-hover:border-white/65 group-hover:scale-[1.02]"
  );

  // 1. 1x4 vertical strip (logo bottom-center)
  if (layout === "strip") {
    return (
      <div className={cn(frameClasses, "h-44 w-[76px] sm:h-52 sm:w-[90px] gap-1.5 p-2 pb-1.5")}>
        <div className="flex flex-1 flex-col gap-1.5">
          {[0, 1, 2, 3].map((idx) => (
            <div key={idx} className="flex-1 bg-zinc-100" />
          ))}
        </div>
        <div className="flex h-6 items-center justify-center">
          <FrameLogoMark className="size-3" />
        </div>
      </div>
    );
  }

  // 2. 2x2 grid (logo bottom-center)
  if (layout === "grid") {
    return (
      <div className={cn(frameClasses, "h-44 w-[132px] sm:h-52 sm:w-[154px] gap-1.5 p-2 pb-1.5")}>
        <div className="grid flex-1 grid-cols-2 grid-rows-2 gap-1.5">
          {[0, 1, 2, 3].map((idx) => (
            <div key={idx} className="bg-zinc-100" />
          ))}
        </div>
        <div className="flex h-5 items-center justify-center">
          <FrameLogoMark className="size-3" />
        </div>
      </div>
    );
  }

  // 3. 3 horizontal rows (logo top-center)
  if (layout === "rows3") {
    return (
      <div className={cn(frameClasses, "h-44 w-[132px] sm:h-52 sm:w-[154px] gap-1.5 p-2 pt-1.5")}>
        <div className="flex h-5 items-center justify-center">
          <FrameLogoMark className="size-3" />
        </div>
        <div className="flex flex-1 flex-col gap-1.5">
          {[0, 1, 2].map((idx) => (
            <div key={idx} className="flex-1 bg-zinc-100" />
          ))}
        </div>
      </div>
    );
  }

  // 4. 2 staggered diagonal cuts (logo bottom-left)
  if (layout === "diagonal2") {
    return (
      <div className={cn(frameClasses, "h-44 w-[132px] sm:h-52 sm:w-[154px]")}>
        <div className="absolute left-[8.7%] top-[6.1%] h-[41.4%] w-[47.6%] bg-zinc-100" />
        <div className="absolute left-0 top-[52%] flex h-[41.4%] w-[43.8%] items-center justify-center">
          <FrameLogoMark className="size-4 sm:size-5" />
        </div>
        <div className="absolute left-[43.8%] top-[52%] h-[41.4%] w-[47.6%] bg-zinc-100" />
      </div>
    );
  }

  // 5. 3x3 grid (logo bottom-right)
  if (layout === "grid3x3") {
    return (
      <div className={cn(frameClasses, "h-44 w-[132px] sm:h-52 sm:w-[154px] gap-1.5 p-2 pb-1.5")}>
        <div className="grid flex-1 grid-cols-3 grid-rows-3 gap-1">
          {Array.from({ length: 9 }).map((_, idx) => (
            <div key={idx} className="bg-zinc-100" />
          ))}
        </div>
        <div className="flex h-5 items-center justify-end pr-0.5">
          <FrameLogoMark className="size-3" />
        </div>
      </div>
    );
  }

  // 6. 1+3 hero (logo top-center)
  return (
    <div className={cn(frameClasses, "h-44 w-[132px] sm:h-52 sm:w-[154px] gap-1.5 p-2 pt-1.5")}>
      <div className="flex h-5 items-center justify-center">
        <FrameLogoMark className="size-4" />
      </div>
      <div className="flex flex-1 flex-col gap-1.5">
        <div className="flex-[2.2] bg-zinc-100" />
        <div className="grid flex-1 grid-cols-3 gap-1">
          {[0, 1, 2].map((idx) => (
            <div key={idx} className="bg-zinc-100" />
          ))}
        </div>
      </div>
    </div>
  );
}

export function LayoutSelectScreen({
  selectedLayout,
  onSelectChange,
  onStartShooting,
}: LayoutSelectScreenProps) {
  return (
    <div className="min-h-dvh bg-[#050507] text-zinc-100 flex flex-col">
      <main className="flex flex-1 flex-col items-center justify-center px-4 py-8 sm:px-6">
        <div className="flex w-full max-w-3xl flex-col items-center gap-8 sm:gap-10">
          {/* 2x3 grid of 6 frame cutouts */}
          <div className="grid grid-cols-2 sm:grid-cols-3 items-center justify-items-center gap-5 sm:gap-8 w-full">
            {LAYOUT_OPTIONS.map((option) => {
              const active = selectedLayout === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => onSelectChange(option.id)}
                  aria-label={`${option.shortLabel} 선택`}
                  aria-pressed={active}
                  className={cn(
                    "group relative flex items-center justify-center rounded-xl p-2 transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white",
                    active && "ring-2 ring-white/85 ring-offset-4 ring-offset-[#050507]"
                  )}
                >
                  <MinimalFrameCutout layout={option.id} active={active} />
                </button>
              );
            })}
          </div>

          <Button
            type="button"
            size="lg"
            onClick={onStartShooting}
            className="h-12 min-w-[180px] rounded-full bg-white text-zinc-950 hover:bg-zinc-200 text-sm font-bold tracking-wide shadow-[0_0_28px_rgba(255,255,255,0.2)] transition-transform hover:scale-105"
          >
            촬영하기
          </Button>
        </div>
      </main>

      <FooterCredit />
    </div>
  );
}
