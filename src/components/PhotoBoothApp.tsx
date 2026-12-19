"use client";

import * as React from "react";
import {
  Calendar,
  Camera,
  Check,
  Download,
  Eraser,
  Grid2x2,
  Grid3x3,
  Image as ImageIcon,
  ImagePlus,
  Lightbulb,
  LightbulbOff,
  Palette,
  RotateCcw,
  Share2,
  ShieldCheck,
  Sparkles,
  Square,
  Timer,
  Trash2,
  Type,
  X,
} from "lucide-react";
import { cn } from "cn";

import { CameraStage, type CameraStageHandle } from "@/components/CameraStage";
import { FramePreview } from "@/components/FramePreview";
import { LayoutSelectScreen } from "@/components/LayoutSelectScreen";
import { LensIntro } from "@/components/LensIntro";
import { ShareModal } from "@/components/ShareModal";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { playCountdownBeep, playShutterSound, unlockAudio } from "@/lib/audio";
import { canvasToBlob, renderCompositeToCanvas } from "@/lib/canvas-renderer";
import {
  BACKDROPS,
  type BackdropId,
  type BoothPhase,
  type CapturedPhoto,
  FILTERS,
  type FilterId,
  formatDateStamp,
  formatFileTimestamp,
  FRAME_COLORS,
  type FrameColorId,
  getBackdropConfig,
  getCutCount,
  getLayoutConfig,
  type LayoutType,
  MAX_CAPTION_LENGTH,
  REST_SECONDS,
  type TimerSeconds,
} from "@/lib/photobooth";

type AppScreen = "intro" | "layout" | "studio";
type MobileTab = "camera" | "studio";

const emptySubscribe = () => () => {};
const getClientDateSnapshot = () => formatDateStamp(new Date());
const getServerDateSnapshot = () => "";

function createEmptySlots(count: number): (CapturedPhoto | null)[] {
  return Array.from({ length: count }, () => null);
}

export function PhotoBoothApp() {
  const cameraRef = React.useRef<CameraStageHandle | null>(null);
  const customBgInputRef = React.useRef<HTMLInputElement | null>(null);
  const runIdRef = React.useRef<number>(0);
  const soundEnabledRef = React.useRef<boolean>(true);
  const toastTimerRef = React.useRef<number | null>(null);
  const shareUrlRef = React.useRef<string | null>(null);
  const lastColorFilterRef = React.useRef<FilterId>("original");

  // Flow: intro (lens -> welcome!) -> layout (1x4 / 2x2 / 3x3 picker) -> studio (shooting + framing)
  const [screen, setScreen] = React.useState<AppScreen>("intro");

  // Camera & shooting state
  const [cameraReady, setCameraReady] = React.useState(false);
  const [timerSeconds, setTimerSeconds] = React.useState<TimerSeconds>(3);
  const [soundEnabled, setSoundEnabled] = React.useState(true);
  const [phase, setPhase] = React.useState<BoothPhase>("idle");
  const [currentCutIndex, setCurrentCutIndex] = React.useState(0);
  const [countdown, setCountdown] = React.useState(0);
  const [restRemaining, setRestRemaining] = React.useState(0);
  const [flashKey, setFlashKey] = React.useState(0);
  const [retakeTargetIndex, setRetakeTargetIndex] = React.useState<number | null>(null);
  const [layout, setLayout] = React.useState<LayoutType>("strip");
  const [photos, setPhotos] = React.useState<(CapturedPhoto | null)[]>(() =>
    createEmptySlots(4)
  );

  // Studio backdrop + custom backdrop (max 1) + frame customization state
  // Default before selecting any backdrop image: solid black (#000000)
  const [selectedBackdropId, setSelectedBackdropId] = React.useState<BackdropId | null>(null);
  const [customBackdropUrl, setCustomBackdropUrl] = React.useState<string | null>(null);
  const [baseScreenTheme, setBaseScreenTheme] = React.useState<"black" | "white">("black");
  const [lightsOn, setLightsOn] = React.useState<boolean>(true);
  const [useBackdropAsFrame, setUseBackdropAsFrame] = React.useState<boolean>(false);
  const [frameColorId, setFrameColorId] = React.useState<FrameColorId>("black");
  const [filterId, setFilterId] = React.useState<FilterId>("original");
  const [caption, setCaption] = React.useState("");
  const dateText = React.useSyncExternalStore(
    emptySubscribe,
    getClientDateSnapshot,
    getServerDateSnapshot
  );
  const [showDate, setShowDate] = React.useState(true);

  // UI & export state
  const [mobileTab, setMobileTab] = React.useState<MobileTab>("camera");
  const [isExporting, setIsExporting] = React.useState(false);
  const [toastMessage, setToastMessage] = React.useState<string | null>(null);
  const [shareModalOpen, setShareModalOpen] = React.useState(false);
  const [shareImageUrl, setShareImageUrl] = React.useState<string | null>(null);
  const [shareImageBlob, setShareImageBlob] = React.useState<Blob | null>(null);
  const [shareFilename, setShareFilename] = React.useState("photobooth.png");

  const totalCuts = getCutCount(layout);
  const layoutConfig = getLayoutConfig(layout);

  React.useEffect(() => {
    soundEnabledRef.current = soundEnabled;
  }, [soundEnabled]);

  React.useEffect(() => {
    return () => {
      runIdRef.current += 1;
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
      if (shareUrlRef.current) {
        URL.revokeObjectURL(shareUrlRef.current);
      }
    };
  }, []);

  const showToast = React.useCallback((message: string) => {
    setToastMessage(message);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastMessage(null);
      toastTimerRef.current = null;
    }, 2600);
  }, []);

  const waitMs = React.useCallback((ms: number, runId: number): Promise<boolean> => {
    return new Promise((resolve) => {
      window.setTimeout(() => {
        resolve(runIdRef.current === runId);
      }, ms);
    });
  }, []);

  const triggerShutterEffects = React.useCallback(() => {
    setFlashKey((k) => k + 1);
    if (soundEnabledRef.current) {
      playShutterSound();
    }
  }, []);

  const runCountdown = React.useCallback(
    async (seconds: number, runId: number): Promise<boolean> => {
      for (let remain = seconds; remain >= 1; remain--) {
        if (runIdRef.current !== runId) return false;
        setCountdown(remain);
        if (soundEnabledRef.current) {
          playCountdownBeep(remain === 1);
        }
        const ok = await waitMs(1000, runId);
        if (!ok) return false;
      }
      setCountdown(0);
      return true;
    },
    [waitMs]
  );

  const runRest = React.useCallback(
    async (seconds: number, runId: number): Promise<boolean> => {
      for (let remain = seconds; remain >= 1; remain--) {
        if (runIdRef.current !== runId) return false;
        setRestRemaining(remain);
        const ok = await waitMs(1000, runId);
        if (!ok) return false;
      }
      setRestRemaining(0);
      return true;
    },
    [waitMs]
  );

  const captureIntoSlot = React.useCallback(
    (slotIndex: number): boolean => {
      const dataUrl = cameraRef.current?.captureRawFrame() ?? null;
      if (!dataUrl) {
        showToast("카메라 화면을 캡처하지 못했어요. 다시 시도해 주세요.");
        return false;
      }
      triggerShutterEffects();
      setPhotos((prev) => {
        const next = [...prev];
        next[slotIndex] = { rawDataUrl: dataUrl, takenAt: Date.now() };
        return next;
      });
      return true;
    },
    [showToast, triggerShutterEffects]
  );

  const cancelSequence = React.useCallback(() => {
    runIdRef.current += 1;
    setPhase("idle");
    setCountdown(0);
    setRestRemaining(0);
    setRetakeTargetIndex(null);
  }, []);

  const applyLayoutChange = (nextLayout: LayoutType, enterStudio = false) => {
    const nextCount = getCutCount(nextLayout);
    cancelSequence();
    setLayout(nextLayout);
    setPhotos((prev) => {
      const next = createEmptySlots(nextCount);
      for (let i = 0; i < Math.min(prev.length, nextCount); i++) {
        next[i] = prev[i];
      }
      return next;
    });
    if (enterStudio) {
      setMobileTab("camera");
      setScreen("studio");
    } else {
      showToast(`${getLayoutConfig(nextLayout).label}으로 변경했어요.`);
    }
  };

  const handleSelectFilter = (nextFilter: FilterId) => {
    if (nextFilter !== "bw") {
      lastColorFilterRef.current = nextFilter;
    }
    setFilterId(nextFilter);
  };

  const handleToggleResultBw = () => {
    if (filterId === "bw") {
      const restore = lastColorFilterRef.current === "bw" ? "original" : lastColorFilterRef.current;
      setFilterId(restore);
      showToast("컬러 모드로 전환했어요.");
    } else {
      lastColorFilterRef.current = filterId;
      setFilterId("bw");
      showToast("흑백 모드로 전환했어요. 이대로 저장할 수 있어요.");
    }
  };

  const handleSelectBackdrop = (id: BackdropId) => {
    if (id === "custom" && !customBackdropUrl) return;
    setSelectedBackdropId(id);
    setUseBackdropAsFrame(true);
    const chosen = getBackdropConfig(id, customBackdropUrl);
    if (chosen) {
      showToast(`촬영 배경을 '${chosen.label}'(으)로 변경했어요.`);
    }
  };

  const handleTriggerCustomBackdropUpload = () => {
    if (customBackdropUrl) {
      showToast("사용자 배경은 1개만 추가할 수 있어요. 삭제 후 다시 업로드해 주세요.");
      return;
    }
    customBgInputRef.current?.click();
  };

  const handleCustomBackdropFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    if (customBackdropUrl) {
      showToast("기존 사용자 배경을 삭제한 뒤 다시 업로드해 주세요.");
      return;
    }

    if (!file.type.startsWith("image/")) {
      showToast("이미지 파일만 배경으로 추가할 수 있어요.");
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== "string") return;
      setCustomBackdropUrl(reader.result);
      setSelectedBackdropId("custom");
      setUseBackdropAsFrame(true);
      showToast("내 배경을 추가했어요! 삭제 후 다른 사진으로 바꿀 수 있어요.");
    };
    reader.onerror = () => {
      showToast("배경 이미지를 불러오지 못했어요. 다시 시도해 주세요.");
    };
    reader.readAsDataURL(file);
  };

  const handleDeleteCustomBackdrop = () => {
    setCustomBackdropUrl(null);
    if (selectedBackdropId === "custom") {
      setSelectedBackdropId(null);
      setUseBackdropAsFrame(false);
    }
    showToast("사용자 배경을 삭제했어요. 새 배경을 업로드할 수 있어요.");
  };

  const handleSelectBaseTheme = (theme: "black" | "white") => {
    setSelectedBackdropId(null);
    setBaseScreenTheme(theme);
    setFrameColorId(theme);
    setUseBackdropAsFrame(false);
    showToast(
      theme === "black"
        ? "촬영 배경을 기본 블랙으로 변경했어요."
        : "촬영 배경을 기본 화이트로 변경했어요."
    );
  };

  const handleSelectFrameColor = (id: FrameColorId) => {
    setFrameColorId(id);
    setUseBackdropAsFrame(false);
    if (id === "black" || id === "white") {
      setSelectedBackdropId(null);
      setBaseScreenTheme(id);
    }
  };

  const handleStartSequence = async () => {
    if (phase !== "idle" || !cameraReady) return;
    unlockAudio();

    const runId = ++runIdRef.current;
    const count = getCutCount(layout);
    setMobileTab("camera");
    setRetakeTargetIndex(null);
    setPhotos(createEmptySlots(count));

    for (let idx = 0; idx < count; idx++) {
      if (runIdRef.current !== runId) return;

      setCurrentCutIndex(idx);
      setPhase("countdown");
      const countdownOk = await runCountdown(timerSeconds, runId);
      if (!countdownOk) return;

      const captured = captureIntoSlot(idx);
      if (!captured) {
        cancelSequence();
        return;
      }

      if (idx < count - 1) {
        setCurrentCutIndex(idx + 1);
        setPhase("rest");
        const restOk = await runRest(REST_SECONDS, runId);
        if (!restOk) return;
      } else {
        const doneOk = await waitMs(480, runId);
        if (!doneOk) return;
      }
    }

    setPhase("idle");
    setCountdown(0);
    setRestRemaining(0);
    setMobileTab("studio");
    showToast(`${count}컷 촬영이 완료되었어요! 흑백 전환이나 문구를 꾸며 저장해 보세요.`);
  };

  const handleRetakeCut = async (slotIndex: number) => {
    if (phase !== "idle") return;
    if (!cameraReady) {
      showToast("카메라가 연결되지 않았어요. 먼저 카메라 권한을 확인해 주세요.");
      setMobileTab("camera");
      return;
    }

    unlockAudio();
    const runId = ++runIdRef.current;

    setMobileTab("camera");
    setRetakeTargetIndex(slotIndex);
    setCurrentCutIndex(slotIndex);
    setPhase("retake-countdown");

    const countdownOk = await runCountdown(timerSeconds, runId);
    if (!countdownOk) return;

    const captured = captureIntoSlot(slotIndex);
    if (!captured) {
      cancelSequence();
      return;
    }

    const doneOk = await waitMs(480, runId);
    if (!doneOk) return;

    setPhase("idle");
    setCountdown(0);
    setRetakeTargetIndex(null);
    setMobileTab("studio");
    showToast(`${slotIndex + 1}번 컷을 새로 촬영했어요!`);
  };

  const handleResetAll = () => {
    cancelSequence();
    setPhotos(createEmptySlots(totalCuts));
    setMobileTab("camera");
    showToast("촬영한 사진을 모두 초기화했어요.");
  };

  const handleUploadFallbackPhoto = (dataUrl: string) => {
    setPhotos((prev) => {
      const next = [...prev];
      const emptyIdx = next.findIndex((item) => item === null);
      const targetIdx = emptyIdx !== -1 ? emptyIdx : 0;
      next[targetIdx] = { rawDataUrl: dataUrl, takenAt: Date.now() };
      return next;
    });
    showToast("사진을 프레임에 추가했어요.");
  };

  const activeFrameBackdropId = useBackdropAsFrame ? selectedBackdropId : null;
  const activeBackdrop = selectedBackdropId
    ? getBackdropConfig(selectedBackdropId, customBackdropUrl)
    : null;
  const isLightScreenBg = activeBackdrop ? activeBackdrop.isLight : baseScreenTheme === "white";
  const currentBgLabel = activeBackdrop
    ? activeBackdrop.label
    : baseScreenTheme === "white"
      ? "화이트 (기본)"
      : "블랙 (기본)";

  const buildCompositeExport = React.useCallback(async (): Promise<{
    blob: Blob;
    filename: string;
  }> => {
    const offscreen = document.createElement("canvas");
    await renderCompositeToCanvas(offscreen, {
      photos,
      layout,
      frameColorId,
      frameBackdropId: activeFrameBackdropId,
      customBackdropUrl,
      filterId,
      caption,
      dateText,
      showDate,
    });
    const blob = await canvasToBlob(offscreen);
    const filename = `photobooth-${formatFileTimestamp(new Date())}.png`;
    return { blob, filename };
  }, [
    photos,
    layout,
    frameColorId,
    activeFrameBackdropId,
    customBackdropUrl,
    filterId,
    caption,
    dateText,
    showDate,
  ]);

  const triggerBlobDownload = (blob: Blob, filename: string) => {
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);
  };

  const handleSaveImage = async () => {
    if (isExporting) return;
    setIsExporting(true);
    try {
      const { blob, filename } = await buildCompositeExport();
      triggerBlobDownload(blob, filename);
      showToast("고해상도 PNG 이미지를 저장했어요!");
    } catch {
      showToast("이미지 저장 중 오류가 발생했어요. 다시 시도해 주세요.");
    } finally {
      setIsExporting(false);
    }
  };

  const openFallbackShareModal = (blob: Blob, filename: string) => {
    if (shareUrlRef.current) {
      URL.revokeObjectURL(shareUrlRef.current);
    }
    const url = URL.createObjectURL(blob);
    shareUrlRef.current = url;
    setShareImageBlob(blob);
    setShareImageUrl(url);
    setShareFilename(filename);
    setShareModalOpen(true);
  };

  const handleShareImage = async () => {
    if (isExporting) return;
    setIsExporting(true);
    try {
      const { blob, filename } = await buildCompositeExport();
      const file = new File([blob], filename, { type: "image/png" });

      const canNativeShare =
        typeof navigator !== "undefined" &&
        typeof navigator.share === "function" &&
        typeof navigator.canShare === "function" &&
        navigator.canShare({ files: [file] });

      if (canNativeShare) {
        try {
          await navigator.share({
            files: [file],
            title: "네컷 스튜디오",
            text: caption.trim() || "오늘 찍은 포토부스 사진이에요!",
          });
          showToast("공유가 완료되었어요!");
          return;
        } catch (err) {
          if (err instanceof DOMException && err.name === "AbortError") {
            return;
          }
        }
      }

      openFallbackShareModal(blob, filename);
    } catch {
      showToast("공유 이미지를 준비하는 중 오류가 발생했어요.");
    } finally {
      setIsExporting(false);
    }
  };

  const isBusy = phase !== "idle";
  const capturedCount = photos.slice(0, totalCuts).filter(Boolean).length;
  const hasAnyPhoto = capturedCount > 0;
  const isBwActive = filterId === "bw";

  // Step 1: Locked wide-angle lens + Christmas photo-booth -> click -> welcome!
  if (screen === "intro") {
    return <LensIntro onEnter={() => setScreen("layout")} />;
  }

  // Step 2: Layout selection screen (1x4 strip, 2x2 grid, 3x3 grid) right after welcome!
  if (screen === "layout") {
    return (
      <LayoutSelectScreen
        selectedLayout={layout}
        onSelect={(chosen) => applyLayoutChange(chosen, true)}
        onBackToIntro={() => setScreen("intro")}
      />
    );
  }

  // Step 3: Black-box shooting studio
  return (
    <div className="min-h-dvh bg-[#050507] text-zinc-100">
      {/* Shared hidden file input for adding max 1 custom user backdrop */}
      <input
        ref={customBgInputRef}
        type="file"
        accept="image/*"
        onChange={handleCustomBackdropFileChange}
        className="hidden"
      />

      {/* Black-box studio header */}
      <header className="sticky top-0 z-30 border-b border-white/10 bg-[#050507]/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-2 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-white text-zinc-950 shadow-xs">
              <Camera className="size-4.5" />
            </div>
            <div className="min-w-0">
              <h1 className="truncate text-base sm:text-lg font-bold tracking-tight text-white">
                네컷 스튜디오
              </h1>
              <p className="hidden sm:block text-xs text-zinc-400">
                {layoutConfig.label} · {totalCuts}컷 연속 촬영
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2">
            <Badge
              variant="secondary"
              className="bg-white/10 text-zinc-200 border border-white/10 font-medium tabular-nums"
            >
              {capturedCount} / {totalCuts} 컷
            </Badge>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={isBusy}
              onClick={() => setScreen("layout")}
              className="rounded-full text-zinc-300 hover:bg-white/10 hover:text-white px-2.5"
            >
              <Grid2x2 className="size-3.5" />
              <span className="hidden sm:inline">레이아웃</span>
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={isBusy}
              onClick={() => {
                cancelSequence();
                setScreen("intro");
              }}
              className="hidden sm:inline-flex rounded-full text-zinc-400 hover:bg-white/10 hover:text-white"
            >
              입구로
            </Button>
            {hasAnyPhoto && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={isBusy}
                onClick={handleResetAll}
                className="rounded-full border-white/20 bg-white/5 text-zinc-200 hover:bg-white/10 hover:text-white"
              >
                <RotateCcw className="size-3.5" />
                <span className="hidden sm:inline">전체 다시 찍기</span>
                <span className="sm:hidden">초기화</span>
              </Button>
            )}
          </div>
        </div>

        {/* Mobile segmented tab switcher */}
        <div className="mx-auto max-w-6xl px-4 pb-2.5 lg:hidden">
          <div className="grid grid-cols-2 gap-1 rounded-xl bg-white/10 p-1">
            <button
              type="button"
              onClick={() => setMobileTab("camera")}
              className={cn(
                "flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-semibold transition-all",
                mobileTab === "camera"
                  ? "bg-white text-zinc-950 shadow-xs"
                  : "text-zinc-300 hover:text-white"
              )}
            >
              <Camera className="size-3.5" />
              카메라 촬영
            </button>
            <button
              type="button"
              onClick={() => setMobileTab("studio")}
              className={cn(
                "flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-semibold transition-all",
                mobileTab === "studio"
                  ? "bg-white text-zinc-950 shadow-xs"
                  : "text-zinc-300 hover:text-white"
              )}
            >
              <Sparkles className="size-3.5" />
              결과물 · 저장
              {hasAnyPhoto && (
                <span className="inline-flex size-4 items-center justify-center rounded-full bg-zinc-950 text-[10px] font-bold text-white">
                  {capturedCount}
                </span>
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Main black-box booth workspace */}
      <main className="mx-auto grid max-w-6xl grid-cols-1 gap-6 px-4 py-5 pb-14 sm:px-6 lg:grid-cols-[minmax(0,1.26fr)_minmax(380px,0.9fr)] lg:items-start lg:py-7">
        {/* LEFT COLUMN: 5 default backdrop circles + max-1 custom backdrop add/delete + dark booth stage with pure-white LEDs */}
        <section
          className={cn(
            "flex flex-col gap-4",
            mobileTab !== "camera" && "hidden lg:flex"
          )}
        >
          {/* Black-box photo booth interior enclosure (strictly pure black outside shooting screen) */}
          <div className="relative overflow-hidden rounded-3xl border border-white/10 bg-[#050507] p-3 sm:p-5 shadow-[0_24px_70px_rgba(0,0,0,0.9)]">
            <div className="relative z-10 flex flex-col gap-4 sm:gap-5">
              {/* Top row: 5 default backdrop circles + max 1 custom user backdrop upload/delete */}
              <div className="flex flex-col items-center gap-3 pt-0.5">
                <div className="flex flex-wrap items-center justify-center gap-2.5 sm:gap-3.5">
                  {BACKDROPS.map((backdrop) => {
                    const active = selectedBackdropId === backdrop.id;
                    return (
                      <button
                        key={backdrop.id}
                        type="button"
                        onClick={() => handleSelectBackdrop(backdrop.id)}
                        title={`배경지: ${backdrop.label}`}
                        aria-label={`${backdrop.label} 배경지 선택`}
                        aria-pressed={active}
                        className={cn(
                          "group relative size-10 sm:size-11 shrink-0 overflow-hidden rounded-full transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white",
                          active
                            ? "scale-110 ring-2 ring-white ring-offset-2 ring-offset-[#050507] shadow-[0_0_16px_rgba(255,255,255,0.35)]"
                            : "opacity-85 ring-1 ring-white/30 hover:opacity-100 hover:scale-105"
                        )}
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={backdrop.imageUrl}
                          alt={backdrop.label}
                          className="h-full w-full object-cover"
                        />
                        {active && (
                          <span className="absolute inset-0 flex items-center justify-center bg-black/28">
                            <Check className="size-4 text-white drop-shadow" />
                          </span>
                        )}
                      </button>
                    );
                  })}

                  {/* Divider */}
                  <span className="h-6 w-px bg-white/15 mx-0.5" aria-hidden="true" />

                  {/* Custom User Backdrop Slot (Max 1: add button OR uploaded image with delete button) */}
                  {customBackdropUrl ? (
                    <div className="relative shrink-0">
                      <button
                        type="button"
                        onClick={() => handleSelectBackdrop("custom")}
                        title="내 배경 선택"
                        aria-label="내 배경 선택"
                        aria-pressed={selectedBackdropId === "custom"}
                        className={cn(
                          "relative size-10 sm:size-11 overflow-hidden rounded-full transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white",
                          selectedBackdropId === "custom"
                            ? "scale-110 ring-2 ring-white ring-offset-2 ring-offset-[#050507] shadow-[0_0_16px_rgba(255,255,255,0.35)]"
                            : "opacity-90 ring-1 ring-white/40 hover:opacity-100 hover:scale-105"
                        )}
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={customBackdropUrl}
                          alt="사용자 추가 배경"
                          className="h-full w-full object-cover"
                        />
                        {selectedBackdropId === "custom" && (
                          <span className="absolute inset-0 flex items-center justify-center bg-black/28">
                            <Check className="size-4 text-white drop-shadow" />
                          </span>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={handleDeleteCustomBackdrop}
                        aria-label="사용자 배경 삭제"
                        title="사용자 배경 삭제"
                        className="absolute -top-1 -right-1 flex size-5 items-center justify-center rounded-full bg-rose-500 text-white ring-2 ring-[#050507] shadow hover:bg-rose-400 transition-colors"
                      >
                        <X className="size-3 stroke-[3]" />
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={handleTriggerCustomBackdropUpload}
                      title="내 배경 추가 (최대 1개)"
                      aria-label="사용자 배경 추가"
                      className="flex h-10 sm:h-11 items-center gap-1.5 rounded-full border border-dashed border-white/35 bg-white/5 px-3 text-[11px] font-semibold text-zinc-200 transition-all hover:border-white/70 hover:bg-white/10 hover:text-white"
                    >
                      <ImagePlus className="size-3.5" />
                      <span>배경 추가</span>
                    </button>
                  )}
                </div>

                {/* Base Black/White background toggle + Pure White LED Light ON/OFF toggle + active label */}
                <div className="flex flex-wrap items-center justify-center gap-2 sm:gap-3">
                  <div className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-zinc-950 p-1">
                    <button
                      type="button"
                      onClick={() => handleSelectBaseTheme("black")}
                      aria-pressed={selectedBackdropId === null && baseScreenTheme === "black"}
                      className={cn(
                        "flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-semibold transition-all",
                        selectedBackdropId === null && baseScreenTheme === "black"
                          ? "bg-white text-zinc-950"
                          : "text-zinc-300 hover:text-white"
                      )}
                    >
                      <span className="size-2.5 rounded-full bg-black ring-1 ring-zinc-400" />
                      블랙
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSelectBaseTheme("white")}
                      aria-pressed={selectedBackdropId === null && baseScreenTheme === "white"}
                      className={cn(
                        "flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-semibold transition-all",
                        selectedBackdropId === null && baseScreenTheme === "white"
                          ? "bg-white text-zinc-950"
                          : "text-zinc-300 hover:text-white"
                      )}
                    >
                      <span className="size-2.5 rounded-full bg-white ring-1 ring-zinc-400" />
                      화이트
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => setLightsOn((prev) => !prev)}
                    aria-pressed={lightsOn}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-[11px] font-semibold transition-all",
                      lightsOn
                        ? "border-white/80 bg-white text-zinc-950 shadow-[0_0_16px_rgba(255,255,255,0.28)] hover:bg-zinc-200"
                        : "border-white/20 bg-zinc-900 text-zinc-300 hover:bg-zinc-800 hover:text-white"
                    )}
                  >
                    {lightsOn ? (
                      <>
                        <Lightbulb className="size-3.5" />
                        조명 ON
                      </>
                    ) : (
                      <>
                        <LightbulbOff className="size-3.5" />
                        조명 OFF
                      </>
                    )}
                  </button>

                  <span className="flex items-center gap-1 text-[11px] font-medium text-zinc-400">
                    <ImageIcon className="size-3" />
                    <strong className="text-zinc-200">{currentBgLabel}</strong>
                  </span>
                </div>
              </div>

              {/* Shooting screen flanked by TWO pure-white rounded-rectangle LED lights */}
              <div className="flex items-stretch gap-2.5 sm:gap-4 md:gap-5">
                {/* LEFT pure-white LED light (never tinted by backdrop) */}
                <div
                  key={`led-left-${lightsOn ? flashKey : "off"}`}
                  aria-hidden="true"
                  className={cn(
                    "relative w-4 sm:w-8 md:w-10 shrink-0 self-stretch my-1.5 sm:my-2.5 rounded-2xl sm:rounded-[26px] border transition-all duration-300",
                    lightsOn
                      ? "border-white bg-gradient-to-b from-white via-[#fcfcfc] to-white ring-2 ring-zinc-600/80"
                      : "border-zinc-800 bg-zinc-900 ring-1 ring-zinc-800",
                    lightsOn && flashKey > 0 && "strobe-pulse"
                  )}
                  style={
                    lightsOn
                      ? {
                          boxShadow:
                            "0 0 28px 4px rgba(255,255,255,0.55), 0 0 56px 10px rgba(255,255,255,0.22), inset 0 0 14px rgba(255,255,255,0.98)",
                        }
                      : undefined
                  }
                >
                  <div
                    className={cn(
                      "absolute inset-1 rounded-xl sm:rounded-[20px] transition-opacity duration-300",
                      lightsOn ? "bg-white opacity-95" : "bg-zinc-800/40 opacity-40"
                    )}
                  />
                </div>

                {/* CENTER PiP shooting screen: live camera inside selected backdrop/black/white frame */}
                <div
                  className={cn(
                    "relative min-w-0 flex-1 overflow-hidden rounded-2xl p-3.5 sm:p-6 md:p-7 transition-colors duration-300 ring-1",
                    activeBackdrop
                      ? "ring-white/20"
                      : baseScreenTheme === "white"
                        ? "bg-white ring-black/10"
                        : "bg-black ring-white/15"
                  )}
                  style={
                    activeBackdrop
                      ? {
                          backgroundImage: `url(${activeBackdrop.imageUrl})`,
                          backgroundSize: "cover",
                          backgroundPosition: "center",
                        }
                      : undefined
                  }
                >
                  <div
                    className={cn(
                      "relative z-10 overflow-hidden rounded-xl sm:rounded-2xl",
                      isLightScreenBg
                        ? "shadow-[0_14px_38px_rgba(0,0,0,0.28)] ring-1 ring-black/15"
                        : "shadow-[0_14px_38px_rgba(0,0,0,0.72)] ring-1 ring-white/25"
                    )}
                  >
                    <CameraStage
                      ref={cameraRef}
                      filterId={filterId}
                      phase={phase}
                      totalCuts={totalCuts}
                      currentCutIndex={currentCutIndex}
                      countdown={countdown}
                      restRemaining={restRemaining}
                      flashKey={flashKey}
                      soundEnabled={soundEnabled}
                      onToggleSound={() => setSoundEnabled((prev) => !prev)}
                      onReadyChange={setCameraReady}
                      onUploadPhoto={handleUploadFallbackPhoto}
                      retakeTargetIndex={retakeTargetIndex}
                    />
                  </div>
                </div>

                {/* RIGHT pure-white LED light (never tinted by backdrop) */}
                <div
                  key={`led-right-${lightsOn ? flashKey : "off"}`}
                  aria-hidden="true"
                  className={cn(
                    "relative w-4 sm:w-8 md:w-10 shrink-0 self-stretch my-1.5 sm:my-2.5 rounded-2xl sm:rounded-[26px] border transition-all duration-300",
                    lightsOn
                      ? "border-white bg-gradient-to-b from-white via-[#fcfcfc] to-white ring-2 ring-zinc-600/80"
                      : "border-zinc-800 bg-zinc-900 ring-1 ring-zinc-800",
                    lightsOn && flashKey > 0 && "strobe-pulse"
                  )}
                  style={
                    lightsOn
                      ? {
                          boxShadow:
                            "0 0 28px 4px rgba(255,255,255,0.55), 0 0 56px 10px rgba(255,255,255,0.22), inset 0 0 14px rgba(255,255,255,0.98)",
                        }
                      : undefined
                  }
                >
                  <div
                    className={cn(
                      "absolute inset-1 rounded-xl sm:rounded-[20px] transition-opacity duration-300",
                      lightsOn ? "bg-white opacity-95" : "bg-zinc-800/40 opacity-40"
                    )}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Capture action bar */}
          <Card className="border-white/10 bg-zinc-950/90 text-zinc-100 shadow-lg">
            <CardContent className="flex flex-col gap-4 pt-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                {/* Timer selector (3s / 5s) */}
                <div className="flex items-center gap-2">
                  <span className="flex items-center gap-1 text-xs font-semibold text-zinc-400">
                    <Timer className="size-3.5" />
                    타이머
                  </span>
                  <div className="inline-flex rounded-full bg-white/10 p-1 ring-1 ring-white/10">
                    {([3, 5] as TimerSeconds[]).map((sec) => (
                      <button
                        key={sec}
                        type="button"
                        disabled={isBusy}
                        onClick={() => setTimerSeconds(sec)}
                        className={cn(
                          "rounded-full px-3.5 py-1 text-xs font-semibold transition-all disabled:opacity-50",
                          timerSeconds === sec
                            ? "bg-white text-zinc-950 shadow-xs"
                            : "text-zinc-300 hover:text-white"
                        )}
                      >
                        {sec}초
                      </button>
                    ))}
                  </div>
                </div>

                {/* Primary shutter / cancel button */}
                {isBusy ? (
                  <Button
                    type="button"
                    size="lg"
                    variant="destructive"
                    onClick={cancelSequence}
                    className="h-12 w-full sm:w-auto sm:min-w-[190px] rounded-full text-sm font-bold"
                  >
                    <X className="size-4" />
                    촬영 중단
                  </Button>
                ) : (
                  <Button
                    type="button"
                    size="lg"
                    disabled={!cameraReady}
                    onClick={handleStartSequence}
                    className="h-12 w-full sm:w-auto sm:min-w-[205px] rounded-full bg-white text-zinc-950 hover:bg-zinc-200 text-sm font-bold shadow-[0_0_24px_rgba(255,255,255,0.2)]"
                  >
                    <Camera className="size-4.5" />
                    {capturedCount === totalCuts
                      ? `새로 ${totalCuts}컷 촬영하기`
                      : `${totalCuts}컷 촬영 시작`}
                  </Button>
                )}
              </div>

              {/* Quick filter pills right below camera */}
              <div className="space-y-2 border-t border-white/10 pt-3.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-zinc-300">실시간 필터 미리보기</span>
                  <span className="text-[11px] text-zinc-500">
                    촬영 후에도 자유롭게 변경할 수 있어요
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {FILTERS.map((filter) => {
                    const active = filterId === filter.id;
                    return (
                      <button
                        key={filter.id}
                        type="button"
                        onClick={() => handleSelectFilter(filter.id)}
                        className={cn(
                          "flex items-center gap-2 rounded-xl border px-2.5 py-2 text-left transition-all",
                          active
                            ? "border-white bg-white text-zinc-950 shadow-xs"
                            : "border-white/10 bg-white/5 text-zinc-200 hover:border-white/25 hover:bg-white/10"
                        )}
                      >
                        <span
                          className="size-6 shrink-0 rounded-full ring-1 ring-black/20"
                          style={{ background: filter.swatchGradient }}
                        />
                        <div className="min-w-0">
                          <div className="truncate text-xs font-semibold leading-tight">
                            {filter.label}
                          </div>
                          <div
                            className={cn(
                              "truncate text-[10px] leading-tight mt-0.5",
                              active ? "text-zinc-600" : "text-zinc-400"
                            )}
                          >
                            {filter.description}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </CardContent>
          </Card>

          <p className="px-1 text-center lg:text-left text-xs text-zinc-500">
            촬영 버튼을 누르면 <strong className="text-zinc-300">{timerSeconds}초 카운트다운</strong> 후{" "}
            <strong className="text-zinc-300">{totalCuts}컷</strong>이 연속 촬영되며,
            컷 사이에 <strong className="text-zinc-300">2초 쉬는 시간</strong>이 주어집니다.
          </p>
        </section>

        {/* RIGHT COLUMN: Live composite frame preview (+ side B&W toggle), customization, save & share */}
        <section
          className={cn(
            "flex flex-col gap-4",
            mobileTab !== "studio" && "hidden lg:flex"
          )}
        >
          {/* Preview + side B&W toggle button + cut retake tray */}
          <Card className="border-white/10 bg-zinc-950/90 text-zinc-100 shadow-lg">
            <CardContent className="pt-4">
              <FramePreview
                photos={photos}
                layout={layout}
                frameColorId={frameColorId}
                frameBackdropId={activeFrameBackdropId}
                customBackdropUrl={customBackdropUrl}
                filterId={filterId}
                isBwActive={isBwActive}
                onToggleBw={handleToggleResultBw}
                caption={caption}
                dateText={dateText}
                showDate={showDate}
                onRetakeCut={handleRetakeCut}
                isBusy={isBusy}
                retakeTargetIndex={retakeTargetIndex}
              />
            </CardContent>
          </Card>

          {/* Customization controls */}
          <Card className="border-white/10 bg-zinc-950/90 text-zinc-100 shadow-lg">
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center justify-between text-sm font-bold text-white">
                <span className="flex items-center gap-2">
                  <Palette className="size-4 text-zinc-400" />
                  프레임 꾸미기
                </span>
                {useBackdropAsFrame && activeBackdrop && (
                  <Badge className="bg-white/10 text-zinc-200 border border-white/15 text-[10px]">
                    {activeBackdrop.label}
                  </Badge>
                )}
              </CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              {/* Layout toggle (1x4, 2x2, 3x3) */}
              <div className="space-y-2">
                <span className="text-xs font-semibold text-zinc-400">레이아웃</span>
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => applyLayoutChange("strip")}
                    className={cn(
                      "flex flex-col items-center justify-center gap-1 rounded-xl border py-2.5 px-2 text-xs font-semibold transition-all disabled:opacity-50",
                      layout === "strip"
                        ? "border-white bg-white text-zinc-950 shadow-xs"
                        : "border-white/10 bg-white/5 text-zinc-300 hover:bg-white/10"
                    )}
                  >
                    <Square className="size-3.5" />
                    <span>1×4 (4컷)</span>
                  </button>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => applyLayoutChange("grid")}
                    className={cn(
                      "flex flex-col items-center justify-center gap-1 rounded-xl border py-2.5 px-2 text-xs font-semibold transition-all disabled:opacity-50",
                      layout === "grid"
                        ? "border-white bg-white text-zinc-950 shadow-xs"
                        : "border-white/10 bg-white/5 text-zinc-300 hover:bg-white/10"
                    )}
                  >
                    <Grid2x2 className="size-3.5" />
                    <span>2×2 (4컷)</span>
                  </button>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => applyLayoutChange("grid3x3")}
                    className={cn(
                      "flex flex-col items-center justify-center gap-1 rounded-xl border py-2.5 px-2 text-xs font-semibold transition-all disabled:opacity-50",
                      layout === "grid3x3"
                        ? "border-white bg-white text-zinc-950 shadow-xs"
                        : "border-white/10 bg-white/5 text-zinc-300 hover:bg-white/10"
                    )}
                  >
                    <Grid3x3 className="size-3.5" />
                    <span>3×3 (9컷)</span>
                  </button>
                </div>
              </div>

              {/* Frame solid color swatches */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-zinc-400">프레임 단색</span>
                  <span className="text-[11px] text-zinc-500">
                    배경지 또는 내 배경도 사용 가능
                  </span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {FRAME_COLORS.map((color) => {
                    const active = !useBackdropAsFrame && frameColorId === color.id;
                    const isDark = color.id === "black";
                    return (
                      <button
                        key={color.id}
                        type="button"
                        onClick={() => handleSelectFrameColor(color.id)}
                        aria-label={`${color.label} 프레임 선택`}
                        className={cn(
                          "flex items-center gap-1.5 rounded-full border py-1.5 pl-1.5 pr-3 text-xs font-medium transition-all",
                          active
                            ? "border-white bg-white/15 text-white ring-1 ring-white"
                            : "border-white/15 bg-white/5 text-zinc-300 hover:border-white/30"
                        )}
                      >
                        <span
                          className="flex size-5 items-center justify-center rounded-full border border-white/25"
                          style={{ backgroundColor: color.swatch }}
                        >
                          {active && (
                            <Check
                              className={cn("size-3 stroke-[3]", isDark ? "text-white" : "text-zinc-900")}
                            />
                          )}
                        </span>
                        {color.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Mobile backdrop + custom upload controls inside studio tab */}
              <div className="space-y-2 lg:hidden">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-zinc-400">배경지 선택</span>
                  {customBackdropUrl ? (
                    <button
                      type="button"
                      onClick={handleDeleteCustomBackdrop}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-rose-400 hover:text-rose-300"
                    >
                      <Trash2 className="size-3" />
                      내 배경 삭제
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={handleTriggerCustomBackdropUpload}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-zinc-300 hover:text-white"
                    >
                      <ImagePlus className="size-3" />
                      배경 추가 (최대 1개)
                    </button>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2.5 py-1">
                  {BACKDROPS.map((backdrop) => {
                    const active = useBackdropAsFrame && selectedBackdropId === backdrop.id;
                    return (
                      <button
                        key={backdrop.id}
                        type="button"
                        onClick={() => handleSelectBackdrop(backdrop.id)}
                        aria-label={`${backdrop.label} 배경지 선택`}
                        className={cn(
                          "relative size-10 shrink-0 overflow-hidden rounded-full transition-all",
                          active
                            ? "scale-110 ring-2 ring-white ring-offset-2 ring-offset-zinc-950"
                            : "opacity-85 ring-1 ring-white/25"
                        )}
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={backdrop.imageUrl}
                          alt={backdrop.label}
                          className="h-full w-full object-cover"
                        />
                      </button>
                    );
                  })}
                  {customBackdropUrl && (
                    <div className="relative">
                      <button
                        type="button"
                        onClick={() => handleSelectBackdrop("custom")}
                        aria-label="내 배경 선택"
                        className={cn(
                          "relative size-10 shrink-0 overflow-hidden rounded-full transition-all",
                          useBackdropAsFrame && selectedBackdropId === "custom"
                            ? "scale-110 ring-2 ring-white ring-offset-2 ring-offset-zinc-950"
                            : "opacity-90 ring-1 ring-white/40"
                        )}
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={customBackdropUrl}
                          alt="사용자 추가 배경"
                          className="h-full w-full object-cover"
                        />
                      </button>
                      <button
                        type="button"
                        onClick={handleDeleteCustomBackdrop}
                        aria-label="사용자 배경 삭제"
                        className="absolute -top-1 -right-1 flex size-4.5 items-center justify-center rounded-full bg-rose-500 text-white ring-2 ring-zinc-950"
                      >
                        <X className="size-2.5 stroke-[3]" />
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {/* Custom caption (max 20 chars) + default today date with explicit Erase button */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="frame-caption"
                    className="flex items-center gap-1 text-xs font-semibold text-zinc-400"
                  >
                    <Type className="size-3.5" />
                    하단 문구
                  </label>
                  <span className="text-[11px] tabular-nums text-zinc-500">
                    {caption.length}/{MAX_CAPTION_LENGTH}
                  </span>
                </div>
                <Input
                  id="frame-caption"
                  value={caption}
                  onChange={(e) => setCaption(e.target.value.slice(0, MAX_CAPTION_LENGTH))}
                  maxLength={MAX_CAPTION_LENGTH}
                  placeholder="짧은 문구 입력 (예: 오늘의 우리)"
                  className="h-10 rounded-xl border-white/15 bg-white/5 text-white placeholder:text-zinc-500 text-sm"
                />

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5">
                  <span className="flex items-center gap-1.5 text-xs text-zinc-400">
                    <Calendar className="size-3.5" />
                    {showDate ? (
                      <>
                        날짜:{" "}
                        <span className="font-mono font-medium text-zinc-200">
                          {dateText || "YYYY.MM.DD"}
                        </span>
                      </>
                    ) : (
                      <span className="text-zinc-500">날짜가 지워졌습니다</span>
                    )}
                  </span>
                  {showDate ? (
                    <Button
                      type="button"
                      size="xs"
                      variant="outline"
                      onClick={() => setShowDate(false)}
                      className="rounded-full border-white/20 bg-white/5 text-zinc-200 hover:bg-rose-500/20 hover:border-rose-400/50 hover:text-rose-200 gap-1"
                    >
                      <Eraser className="size-3" />
                      지우기
                    </Button>
                  ) : (
                    <Button
                      type="button"
                      size="xs"
                      variant="secondary"
                      onClick={() => setShowDate(true)}
                      className="rounded-full bg-white text-zinc-950 hover:bg-zinc-200 gap-1"
                    >
                      <Calendar className="size-3" />
                      날짜 다시 넣기
                    </Button>
                  )}
                </div>
              </div>

              {/* Export & Share actions */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2 border-t border-white/10">
                <Button
                  type="button"
                  size="lg"
                  disabled={!hasAnyPhoto || isExporting || isBusy}
                  onClick={handleSaveImage}
                  className="h-11 rounded-xl bg-white text-zinc-950 hover:bg-zinc-200 font-semibold shadow-sm"
                >
                  <Download className="size-4" />
                  이미지 저장
                </Button>
                <Button
                  type="button"
                  size="lg"
                  variant="outline"
                  disabled={!hasAnyPhoto || isExporting || isBusy}
                  onClick={handleShareImage}
                  className="h-11 rounded-xl border-white/20 bg-white/5 text-white hover:bg-white/10 font-semibold"
                >
                  <Share2 className="size-4" />
                  공유하기
                </Button>
              </div>

              {/* Explicit privacy assurance notice */}
              <div className="flex items-center justify-center gap-1.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 px-3 py-2 text-[11px] font-medium text-emerald-300">
                <ShieldCheck className="size-3.5 shrink-0" />
                <span>사진은 외부로 전송되지 않습니다</span>
              </div>

              {!hasAnyPhoto && (
                <p className="text-center text-xs text-zinc-500">
                  사진을 1컷 이상 촬영하면 저장과 공유를 이용할 수 있어요.
                </p>
              )}
            </CardContent>
          </Card>
        </section>
      </main>

      {/* Non-intrusive bottom toast message */}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 left-1/2 z-50 -translate-x-1/2 rounded-full border border-white/15 bg-zinc-900/95 px-4 py-2.5 text-xs sm:text-sm font-medium text-white shadow-2xl backdrop-blur-md animate-in fade-in slide-in-from-bottom-2 duration-200 whitespace-nowrap"
        >
          {toastMessage}
        </div>
      )}

      {/* Share fallback modal */}
      <ShareModal
        open={shareModalOpen}
        onOpenChange={setShareModalOpen}
        imageUrl={shareImageUrl}
        imageBlob={shareImageBlob}
        filename={shareFilename}
        onDownload={() => {
          if (shareImageBlob) {
            triggerBlobDownload(shareImageBlob, shareFilename);
            showToast("고해상도 PNG 이미지를 저장했어요!");
          }
        }}
      />
    </div>
  );
}
