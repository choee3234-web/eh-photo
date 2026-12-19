"use client";

import * as React from "react";
import { ArrowLeft, ArrowRight, ShieldCheck } from "lucide-react";
import { cn } from "cn";

import { Button } from "@/components/ui/button";
import { LAYOUT_OPTIONS, type LayoutType } from "@/lib/photobooth";

interface LayoutSelectScreenProps {
  selectedLayout: LayoutType;
  onSelect: (layout: LayoutType) => void;
  onBackToIntro: () => void;
}

function LayoutSchematic({ layout }: { layout: LayoutType }) {
  if (layout === "strip") {
    return (
      <div className="flex h-36 w-[74px] flex-col gap-1.5 rounded-lg bg-white p-2 shadow-[0_14px_30px_rgba(0,0,0,0.55)]">
        {[0, 1, 2, 3].map((idx) => (
          <div
            key={idx}
            className="flex-1 rounded-[2px] bg-zinc-900/90 ring-1 ring-black/10"
          />
        ))}
        <div className="h-2.5 flex items-center justify-center">
          <div className="h-1 w-8 rounded-full bg-zinc-300" />
        </div>
      </div>
    );
  }

  if (layout === "grid") {
    return (
      <div className="flex h-32 w-36 flex-col gap-1.5 rounded-lg bg-white p-2.5 shadow-[0_14px_30px_rgba(0,0,0,0.55)]">
        <div className="grid flex-1 grid-cols-2 gap-1.5">
          {[0, 1, 2, 3].map((idx) => (
            <div
              key={idx}
              className="rounded-[2px] bg-zinc-900/90 ring-1 ring-black/10"
            />
          ))}
        </div>
        <div className="h-2.5 flex items-center justify-center">
          <div className="h-1 w-10 rounded-full bg-zinc-300" />
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-36 w-36 flex-col gap-1.5 rounded-lg bg-white p-2.5 shadow-[0_14px_30px_rgba(0,0,0,0.55)]">
      <div className="grid flex-1 grid-cols-3 gap-1">
        {Array.from({ length: 9 }).map((_, idx) => (
          <div
            key={idx}
            className="rounded-[2px] bg-zinc-900/90 ring-1 ring-black/10"
          />
        ))}
      </div>
      <div className="h-2 flex items-center justify-center">
        <div className="h-1 w-12 rounded-full bg-zinc-300" />
      </div>
    </div>
  );
}

export function LayoutSelectScreen({
  selectedLayout,
  onSelect,
  onBackToIntro,
}: LayoutSelectScreenProps) {
  return (
    <div className="min-h-dvh bg-[#050507] text-zinc-100 flex flex-col">
      {/* Minimal top bar */}
      <header className="w-full px-4 py-4 sm:px-6">
        <div className="mx-auto flex max-w-4xl items-center justify-between">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={onBackToIntro}
            className="rounded-full text-zinc-400 hover:bg-white/10 hover:text-white gap-1.5"
          >
            <ArrowLeft className="size-4" />
            입구로
          </Button>
          <span className="text-xs font-medium tracking-widest uppercase text-zinc-500">
            Step 1 · Layout
          </span>
        </div>
      </header>

      {/* Centered layout selector cards */}
      <main className="flex flex-1 flex-col items-center justify-center px-4 pb-12 pt-2 sm:px-6">
        <div className="w-full max-w-4xl space-y-8">
          <div className="space-y-2.5 text-center">
            <h1 className="text-2xl sm:text-4xl font-bold tracking-tight text-white">
              촬영 레이아웃을 선택해 주세요
            </h1>
            <p className="text-sm sm:text-base text-zinc-400">
              원하는 프레임 모양을 누르면 바로 촬영 화면으로 이동합니다.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 sm:gap-5">
            {LAYOUT_OPTIONS.map((option) => {
              const isSelected = selectedLayout === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => onSelect(option.id)}
                  className={cn(
                    "group flex flex-col items-center justify-between gap-5 rounded-3xl border p-6 text-center transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white",
                    isSelected
                      ? "border-white/70 bg-zinc-900 shadow-[0_0_40px_rgba(255,255,255,0.12)]"
                      : "border-white/12 bg-zinc-950/90 hover:border-white/40 hover:bg-zinc-900/90 hover:-translate-y-1"
                  )}
                >
                  {/* Visual frame preview schematic */}
                  <div className="flex h-40 w-full items-center justify-center rounded-2xl bg-[#0d0d11] ring-1 ring-white/5 transition-transform duration-200 group-hover:scale-[1.03]">
                    <LayoutSchematic layout={option.id} />
                  </div>

                  {/* Text info */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-center gap-2">
                      <h2 className="text-base sm:text-lg font-bold text-white">
                        {option.label}
                      </h2>
                    </div>
                    <p className="text-xs leading-relaxed text-zinc-400">
                      {option.description}
                    </p>
                  </div>

                  {/* CTA badge */}
                  <div className="inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-1.5 text-xs font-semibold text-zinc-950 transition-transform group-hover:scale-105">
                    {option.cutCount}컷으로 촬영하기
                    <ArrowRight className="size-3.5" />
                  </div>
                </button>
              );
            })}
          </div>

          <div className="flex items-center justify-center gap-2 text-xs text-zinc-500">
            <ShieldCheck className="size-4 text-emerald-400/90 shrink-0" />
            <span>모든 촬영과 합성은 기기에서만 처리되며 사진은 외부로 전송되지 않습니다.</span>
          </div>
        </div>
      </main>
    </div>
  );
}
