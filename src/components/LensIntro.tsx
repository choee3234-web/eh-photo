"use client";

import * as React from "react";
import { playShutterSound, unlockAudio } from "@/lib/audio";

export type IntroStage = "locked" | "closing" | "welcome" | "leaving";

interface LensIntroProps {
  onEnter: () => void;
}

const SHUTTER_CLOSE_MS = 220;
const WELCOME_DURATION_MS = 1350;

export function LensIntro({ onEnter }: LensIntroProps) {
  const [stage, setStage] = React.useState<IntroStage>("locked");
  const [showPrompt, setShowPrompt] = React.useState(true);
  const closeTimerRef = React.useRef<number | null>(null);
  const welcomeTimerRef = React.useRef<number | null>(null);
  const leaveTimerRef = React.useRef<number | null>(null);

  React.useEffect(() => {
    const promptTimer = window.setTimeout(() => {
      setShowPrompt(false);
    }, 2200);
    return () => {
      window.clearTimeout(promptTimer);
      if (closeTimerRef.current !== null) window.clearTimeout(closeTimerRef.current);
      if (welcomeTimerRef.current !== null) window.clearTimeout(welcomeTimerRef.current);
      if (leaveTimerRef.current !== null) window.clearTimeout(leaveTimerRef.current);
    };
  }, []);

  const handleActivate = React.useCallback(() => {
    if (stage !== "locked") return;
    unlockAudio();
    playShutterSound();
    setShowPrompt(false);
    setStage("closing");

    closeTimerRef.current = window.setTimeout(() => {
      setStage("welcome");
      welcomeTimerRef.current = window.setTimeout(() => {
        setStage("leaving");
        leaveTimerRef.current = window.setTimeout(() => {
          onEnter();
        }, 360);
      }, WELCOME_DURATION_MS);
    }, SHUTTER_CLOSE_MS);
  }, [stage, onEnter]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      handleActivate();
    }
  };

  const isClosing = stage === "closing";
  const isWelcome = stage === "welcome" || stage === "leaving";

  return (
    <div
      role="button"
      tabIndex={0}
      aria-label="클릭하여 사진관 입장하기"
      onClick={handleActivate}
      onKeyDown={handleKeyDown}
      className={`fixed inset-0 z-50 flex items-center justify-center overflow-hidden bg-black select-none transition-opacity duration-400 ${
        stage === "locked"
          ? "cursor-pointer opacity-100"
          : stage === "leaving"
            ? "pointer-events-none opacity-0"
            : "cursor-default opacity-100"
      }`}
    >
      {/* LOCKED & CLOSING: Real lens barrel background with large centered concave photo booth */}
      {!isWelcome && (
        <>
          {/* Full-screen real camera lens barrel photo background */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/images/lens-barrel-bg.jpg"
            alt="카메라 렌즈테 배경"
            draggable={false}
            className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center"
          />

          {/* Subtle dark vignette grounding the edges */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_center,transparent_46%,rgba(0,0,0,0.48)_100%)]"
          />

          {/* Large centered concave/fisheye Christmas photo booth inside the lens opening */}
          <div className="relative z-10 flex items-center justify-center">
            {/* Thin machined metallic integration ring blending seamlessly with real lens barrel */}
            <div
              className="lens-aperture-ring relative flex aspect-square items-center justify-center rounded-full p-[6px] sm:p-[9px]"
              style={{
                background:
                  "linear-gradient(142deg, rgba(130,126,118,0.55) 0%, rgba(28,28,28,0.92) 32%, rgba(8,8,9,0.98) 64%, rgba(92,88,82,0.48) 100%)",
                boxShadow:
                  "0 26px 75px rgba(0,0,0,0.9), 0 0 0 1px rgba(0,0,0,0.95), inset 0 1.5px 3px rgba(255,248,236,0.32), inset 0 -3px 8px rgba(0,0,0,0.9)",
              }}
            >
              {/* Optical glass aperture cavity */}
              <div
                className="relative h-full w-full overflow-hidden rounded-full bg-black"
                style={{
                  boxShadow:
                    "inset 0 12px 32px rgba(0,0,0,0.9), inset 0 -10px 28px rgba(0,0,0,0.85), inset 0 0 0 1px rgba(255,255,255,0.12)",
                }}
              >
                {/* Edited concave/fisheye Christmas photo booth (empty dispenser chute, big fill) */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/images/christmas-booth.jpg?v=9"
                  alt="Merry Christmas self photo-booth"
                  draggable={false}
                  loading="eager"
                  fetchPriority="high"
                  className="h-full w-full scale-[1.11] object-cover"
                />

                {/* Spherical glass dome edge shadow & subtle optical depth */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 rounded-full"
                  style={{
                    background:
                      "radial-gradient(circle at 50% 48%, rgba(255,255,255,0.02) 0%, rgba(255,255,255,0) 58%, rgba(0,0,0,0.22) 78%, rgba(0,0,0,0.68) 100%)",
                    boxShadow:
                      "inset 0 3px 12px rgba(255,245,228,0.22), inset 0 -8px 24px rgba(0,0,0,0.72)",
                  }}
                />

                {/* Upper-left curved glass specular reflection */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 rounded-full"
                  style={{
                    background:
                      "radial-gradient(ellipse 66% 32% at 30% 16%, rgba(255,250,240,0.24) 0%, rgba(255,255,255,0.07) 48%, rgba(255,255,255,0) 74%)",
                    transform: "rotate(-16deg)",
                  }}
                />

                {/* Subtle lower-right lens coating reflection */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 rounded-full"
                  style={{
                    background:
                      "radial-gradient(ellipse 30% 16% at 76% 84%, rgba(168,210,255,0.16) 0%, rgba(255,205,160,0.05) 52%, rgba(0,0,0,0) 78%)",
                    transform: "rotate(-14deg)",
                  }}
                />

                {/* Matte-black aperture shutter closing inward on click */}
                <div
                  aria-hidden="true"
                  className={`pointer-events-none absolute inset-0 rounded-full border-black transition-all duration-200 ease-in ${
                    isClosing ? "border-[54vmin]" : "border-[0vmin]"
                  }`}
                />
              </div>
            </div>
          </div>

          {/* Minimal entrance prompt at bottom (fades out shortly) */}
          <div
            className={`pointer-events-none absolute inset-x-0 bottom-5 sm:bottom-7 z-20 flex justify-center px-4 transition-opacity duration-500 ${
              showPrompt && stage === "locked" ? "opacity-100" : "opacity-0"
            }`}
          >
            <span className="rounded-full border border-white/20 bg-black/60 px-4 py-1.5 text-xs font-medium tracking-wider text-white/90 backdrop-blur-sm">
              화면을 클릭해 입장하기
            </span>
          </div>
        </>
      )}

      {/* WELCOME: Semi-transparent lens barrel background behind "welcome!" */}
      {isWelcome && (
        <div className="relative flex h-full w-full items-center justify-center bg-black">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/images/lens-barrel-bg.jpg"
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
