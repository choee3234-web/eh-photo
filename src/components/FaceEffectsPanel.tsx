"use client";

import * as React from "react";
import { Loader2, TriangleAlert } from "lucide-react";
import { cn } from "cn";

import {
  type BeautySettings,
  type EffectsStatus,
  type FaceEffectsConfig,
  getEffectsStatus,
  hasActiveEffects,
  retryLoadingLandmarker,
  STICKER_OPTIONS,
  subscribeEffectsStatus,
} from "@/lib/face-effects";

interface FaceEffectsPanelProps {
  value: FaceEffectsConfig;
  onChange: (next: FaceEffectsConfig) => void;
}

const SLIDERS: { key: "eye" | "nose"; label: string }[] = [
  { key: "eye", label: "눈 크기" },
  { key: "nose", label: "코 크기" },
];

export function FaceEffectsPanel({ value, onChange }: FaceEffectsPanelProps) {
  const status = React.useSyncExternalStore<EffectsStatus>(
    subscribeEffectsStatus,
    getEffectsStatus,
    () => "idle"
  );
  const active = hasActiveEffects(value);

  const setBeauty = (patch: Partial<BeautySettings>) =>
    onChange({ ...value, beauty: { ...value.beauty, ...patch } });

  return (
    <div className="mx-auto flex w-full max-w-md flex-col gap-3 rounded-2xl border border-white/12 bg-zinc-900/80 p-3 text-zinc-200">
      <div className="flex items-center gap-1.5 text-xs font-semibold text-white">
        효과
        {active && status === "loading" && (
          <span className="ml-auto flex items-center gap-1 text-[11px] font-normal text-zinc-400">
            <Loader2 className="size-3 animate-spin" />
            얼굴 인식 준비 중
          </span>
        )}
      </div>

      <div className="flex gap-1.5 overflow-x-auto pb-0.5" role="radiogroup" aria-label="효과 선택">
        {STICKER_OPTIONS.map((s) => {
          const selected = value.stickerId === s.id;
          return (
            <button
              key={s.id}
              type="button"
              role="radio"
              aria-checked={selected}
              onClick={() => onChange({ ...value, stickerId: s.id })}
              className={cn(
                "flex min-w-12 shrink-0 items-center justify-center rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors",
                selected
                  ? "border-white bg-white text-zinc-950"
                  : "border-white/15 bg-zinc-900 text-zinc-300 hover:border-white/40"
              )}
            >
              {s.label}
            </button>
          );
        })}
      </div>

      <div className="flex items-center justify-between">
        <span className="text-xs font-medium">얼굴 보정</span>
        <button
          type="button"
          role="switch"
          aria-checked={value.beauty.enabled}
          aria-label="보정 효과 켜기/끄기"
          onClick={() => setBeauty({ enabled: !value.beauty.enabled })}
          className={cn(
            "relative h-6 w-11 rounded-full transition-colors",
            value.beauty.enabled ? "bg-emerald-500" : "bg-zinc-700"
          )}
        >
          <span
            className={cn(
              "absolute top-0.5 left-0.5 size-5 rounded-full bg-white transition-transform",
              value.beauty.enabled && "translate-x-5"
            )}
          />
        </button>
      </div>

      <div className={cn("flex flex-col gap-2", !value.beauty.enabled && "pointer-events-none opacity-40")}>
        {SLIDERS.map(({ key, label }) => (
          <label key={key} className="flex items-center gap-2 text-[11px]">
            <span className="w-12 shrink-0">{label}</span>
            <input
              type="range"
              min={0}
              max={100}
              step={1}
              value={value.beauty[key]}
              disabled={!value.beauty.enabled}
              onChange={(e) => setBeauty({ [key]: Number(e.target.value) })}
              aria-label={label}
              className="h-1.5 w-full cursor-pointer accent-white"
            />
            <span className="w-7 text-right tabular-nums text-zinc-300">{value.beauty[key]}</span>
          </label>
        ))}
      </div>

      {active && status === "unavailable" && (
        <div className="flex items-start gap-1.5 rounded-lg bg-amber-500/10 px-2.5 py-2 text-[11px] leading-snug text-amber-200">
          <TriangleAlert className="mt-0.5 size-3.5 shrink-0" />
          <span>
            이 기기/브라우저에서는 얼굴 인식을 사용할 수 없거나 너무 느려서 효과 없이 촬영돼요. 촬영과 사진
            불러오기는 정상 동작합니다.{" "}
            <button type="button" onClick={retryLoadingLandmarker} className="underline underline-offset-2">
              다시 시도
            </button>
          </span>
        </div>
      )}
    </div>
  );
}
