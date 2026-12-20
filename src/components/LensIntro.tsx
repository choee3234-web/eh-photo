"use client";

import * as React from "react";
import { unlockAudio } from "@/lib/audio";

export type IntroStage = "locked" | "welcome" | "done";

interface LensIntroProps {
  onEnter: () => void;
}

const WELCOME_DURATION_MS = 1450;

export function LensIntro({ onEnter }: LensIntroProps) {
  const [stage, setStage] = React.useState<"locked" | "welcome" | "leaving">("locked");
  const [showPrompt, setShowPrompt] = React.useState(true);
  const timerRef = React.useRef<number | null>(null);
  const leaveTimerRef = React.useRef<number | null>(null);

  React.useEffect(() => {
    const promptTimer = window.setTimeout(() => {
      setShowPrompt(false);
    }, 2200);
    return () => {
      window.clearTimeout(promptTimer);
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
      if (leaveTimerRef.current !== null) window.clearTimeout(leaveTimerRef.current);
    };
  }, []);

  const handleActivate = React.useCallback(() => {
    if (stage !== "locked") return;
    unlockAudio();
    setStage("welcome");

    timerRef.current = window.setTimeout(() => {
      setStage("leaving");
      leaveTimerRef.current = window.setTimeout(() => {
        onEnter();
      }, 360);
    }, WELCOME_DURATION_MS);
  }, [stage, onEnter]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      handleActivate();
    }
  };

  return (
    <div
      role="button"
      tabIndex={0}
      aria-label="클릭하여 사진관 입장하기"
      onClick={handleActivate}
      onKeyDown={handleKeyDown}
      className={`fixed inset-0 z-50 flex items-center justify-center overflow-hidden bg-black select-none transition-opacity duration-400 ${
        stage === "locked" ? "cursor-pointer opacity-100" : stage === "welcome" ? "cursor-default opacity-100" : "pointer-events-none opacity-0"
      }`}
    >
      {/* LOCKED VIEW: Christmas photo booth fitted inside the wide-angle camera lens aperture */}
      {stage === "locked" && (
        <>
          {/* Center circular image tucked cleanly inside the black lens aperture */}
          <div className="absolute inset-0 flex items-center justify-center bg-black">
            <div className="relative flex aspect-square h-[min(92dvh,82vw)] w-[min(92dvh,82vw)] items-center justify-center overflow-hidden rounded-full bg-black shadow-[0_0_90px_rgba(0,0,0,0.95)]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/images/christmas-booth.jpg"
                alt="Merry Christmas self photo-booth"
                draggable={false}
                className="h-full w-full object-contain"
              />
            </div>
          </div>

          {/* Wide-angle lens ring overlay (object-contain keeps 70-300mm / 1:2.8 markings visible on all aspect ratios) */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/images/camera-lens.jpg"
            alt="카메라 광각 렌즈"
            draggable={false}
            className="pointer-events-none absolute inset-0 h-full w-full object-contain lg:object-cover mix-blend-lighten"
          />

          {/* Subtle vignette for depth */}
          <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_center,transparent_58%,rgba(0,0,0,0.55)_100%)]" />

          {/* Minimal unobtrusive entrance prompt at bottom (fades out shortly) */}
          <div
            className={`pointer-events-none absolute inset-x-0 bottom-5 sm:bottom-7 flex justify-center px-4 transition-opacity duration-500 ${
              showPrompt ? "opacity-100" : "opacity-0"
            }`}
          >
            <span className="rounded-full border border-white/20 bg-black/55 px-4 py-1.5 text-xs font-medium tracking-wider text-white/85 backdrop-blur-sm">
              화면을 클릭해 입장하기
            </span>
          </div>
        </>
      )}

      {/* WELCOME TRANSITION: Semi-transparent lens image behind crisp "welcome!" text */}
      {stage !== "locked" && (
        <div className="relative flex h-full w-full items-center justify-center bg-black">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/images/camera-lens.jpg"
            alt=""
            aria-hidden="true"
            draggable={false}
            className="welcome-lens-bg pointer-events-none absolute inset-0 h-full w-full object-cover opacity-35"
          />
          <div className="pointer-events-none absolute inset-0 bg-black/45 backdrop-blur-[2px]" />

          <div className="relative z-10 flex flex-col items-center gap-3 px-6 text-center">
            <h2 className="welcome-pop text-5xl sm:text-7xl md:text-8xl font-bold tracking-tight text-white drop-shadow-[0_10px_40px_rgba(255,255,255,0.28)]">
              welcome!
            </h2>
            <p className="welcome-sub text-xs sm:text-sm tracking-[0.28em] uppercase text-white/65">
              Self Photo Booth
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
