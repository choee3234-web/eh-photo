"use client";

import * as React from "react";
import {
  Calendar,
  Camera,
  Check,
  Contrast,
  Download,
  Droplet,
  Eraser,
  ImagePlus,
  Lightbulb,
  LightbulbOff,
  Palette,
  RotateCcw,
  Share2,
  ShieldCheck,
  SlidersHorizontal,
  Square,
  Sun,
  Thermometer,
  Timer,
  Trash2,
  Type,
  X,
} from "lucide-react";
import { cn } from "cn";

import { CameraStage, type CameraStageHandle } from "@/components/CameraStage";
import { FaceEffectsPanel } from "@/components/FaceEffectsPanel";
import { DEFAULT_FACE_EFFECTS, type FaceEffectsConfig } from "@/lib/face-effects";
import { CustomColorPalette } from "@/components/CustomColorPalette";
import { FooterCredit } from "@/components/FooterCredit";
import { FramePreview } from "@/components/FramePreview";
import { LayoutSelectScreen } from "@/components/LayoutSelectScreen";
import { LensIntro } from "@/components/LensIntro";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { playCountdownBeep, playShutterSound, unlockAudio } from "@/lib/audio";
import {
  renderCompositeToBlob,
  type NormalizedPoint,
} from "@/lib/canvas-renderer";
import {
  BACKDROPS,
  type BackdropId,
  type BoothPhase,
  BRAND_LOGO_URL,
  CAPTION_COLORS,
  CAPTION_FONTS,
  type CaptionColorId,
  type CaptionFontId,
  type CapturedPhoto,
  type PhotoFraming,
  DEFAULT_PHOTO_ADJUSTMENTS,
  DESIGN_FRAMES,
  type DesignFrameId,
  FILTERS,
  type FilterId,
  formatDateStamp,
  formatFileTimestamp,
  FRAME_COLORS,
  type FrameColorId,
  getBackdropConfig,
  getCutCount,
  type LayoutType,
  MAX_CAPTION_LENGTH,
  type PhotoAdjustments,
  REST_SECONDS,
  type TimerSeconds,
} from "@/lib/photobooth";

type AppScreen = "intro" | "layout" | "capture" | "result";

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
  const photosRef = React.useRef<(CapturedPhoto | null)[]>([]);

  // Separate screens: intro -> layout -> capture -> (auto) result
  const [screen, setScreen] = React.useState<AppScreen>("intro");

  // Camera & shooting state
  const [cameraReady, setCameraReady] = React.useState(false);
  const [timerSeconds, setTimerSeconds] = React.useState<TimerSeconds>(3);
  const [phase, setPhase] = React.useState<BoothPhase>("idle");
  const [flashKey, setFlashKey] = React.useState(0);
  const [countdown, setCountdown] = React.useState(0);
  const [pendingRetakeIndex, setPendingRetakeIndex] = React.useState<number | null>(null);
  const [layout, setLayout] = React.useState<LayoutType>("strip");
  const [photos, setPhotos] = React.useState<(CapturedPhoto | null)[]>(() =>
    createEmptySlots(4)
  );

  // Backdrop, lighting, and capture filter state
  // Default before selecting any backdrop image: solid black (#000000)
  const [selectedBackdropId, setSelectedBackdropId] = React.useState<BackdropId | null>(null);
  const [customBackdropUrl, setCustomBackdropUrl] = React.useState<string | null>(null);
  const [baseScreenTheme, setBaseScreenTheme] = React.useState<"black" | "white">("black");
  const [lightsOn, setLightsOn] = React.useState<boolean>(true);
  const [useBackdropAsFrame, setUseBackdropAsFrame] = React.useState<boolean>(false);
  const [frameColorId, setFrameColorId] = React.useState<FrameColorId>("black");
  const [designFrameId, setDesignFrameId] = React.useState<DesignFrameId | null>(null);
  const [captureFilterId, setCaptureFilterId] = React.useState<FilterId>("original");
  const [faceEffects, setFaceEffects] = React.useState<FaceEffectsConfig>(DEFAULT_FACE_EFFECTS);

  // Result-only B&W toggle & intensity (cannot change Original/Warm/Cool after shooting)
  const [resultMonochrome, setResultMonochrome] = React.useState<boolean>(false);
  const [resultMonochromeIntensity, setResultMonochromeIntensity] = React.useState<number>(100);
  const [photoAdjustments, setPhotoAdjustments] = React.useState<PhotoAdjustments>(
    DEFAULT_PHOTO_ADJUSTMENTS
  );
  const [activeAdjustKey, setActiveAdjustKey] = React.useState<keyof PhotoAdjustments | null>(null);

  const [caption, setCaption] = React.useState("");
  const [captionFontId, setCaptionFontId] = React.useState<CaptionFontId>("sans");
  const [captionColorId, setCaptionColorId] = React.useState<CaptionColorId>("auto");
  const [customCaptionColor, setCustomCaptionColor] = React.useState<string>("#ff6b81");
  const [colorPaletteOpen, setColorPaletteOpen] = React.useState<boolean>(false);
  const dateText = React.useSyncExternalStore(
    emptySubscribe,
    getClientDateSnapshot,
    getServerDateSnapshot
  );
  const [showDate, setShowDate] = React.useState(false);
  const [captionPosition, setCaptionPosition] = React.useState<NormalizedPoint | null>(null);
  const [datePosition, setDatePosition] = React.useState<NormalizedPoint | null>(null);
  const [showLogo, setShowLogo] = React.useState<boolean>(true);
  const [logoColorId, setLogoColorId] = React.useState<CaptionColorId>("auto");
  const [customLogoColor, setCustomLogoColor] = React.useState<string>("#ffffff");
  const [logoPaletteOpen, setLogoPaletteOpen] = React.useState<boolean>(false);

  // Export & toast state
  const [isExporting, setIsExporting] = React.useState(false);
  const [isSaving, setIsSaving] = React.useState(false);
  const [toastMessage, setToastMessage] = React.useState<string | null>(null);
  const [retakeConfirmOpen, setRetakeConfirmOpen] = React.useState(false);
  const [homeConfirmOpen, setHomeConfirmOpen] = React.useState(false);

  const totalCuts = getCutCount(layout);

  // Keep latest capture filter in ref for async sequence loops
  const captureFilterRef = React.useRef<FilterId>(captureFilterId);
  React.useEffect(() => {
    captureFilterRef.current = captureFilterId;
  }, [captureFilterId]);

  React.useEffect(() => {
    photosRef.current = photos;
  }, [photos]);

  React.useEffect(() => {
    window.scrollTo(0, 0);
  }, [screen]);

  React.useEffect(() => {
    return () => {
      runIdRef.current += 1;
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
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
    }, 2800);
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

  const captureIntoSlot = React.useCallback(
    (slotIndex: number): boolean => {
      const dataUrl = cameraRef.current?.captureRawFrame() ?? null;
      if (!dataUrl) {
        showToast("카메라 화면을 캡처하지 못했어요. 다시 시도해 주세요.");
        return false;
      }
      triggerShutterEffects();
      const lockedFilter = captureFilterRef.current;
      setPhotos((prev) => {
        const next = [...prev];
        next[slotIndex] = {
          rawDataUrl: dataUrl,
          filterId: lockedFilter,
          takenAt: Date.now(),
        };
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
    setPendingRetakeIndex(null);
  }, []);

  const resetResultDecorations = React.useCallback(() => {
    setDesignFrameId(null);
    setResultMonochrome(false);
    setResultMonochromeIntensity(100);
    setPhotoAdjustments(DEFAULT_PHOTO_ADJUSTMENTS);
    setActiveAdjustKey(null);
    setCaption("");
    setCaptionFontId("sans");
    setCaptionColorId("auto");
    setCustomCaptionColor("#ff6b81");
    setColorPaletteOpen(false);
    setShowDate(false);
    setCaptionPosition(null);
    setDatePosition(null);
    setShowLogo(true);
    setLogoColorId("auto");
    setCustomLogoColor("#ffffff");
    setLogoPaletteOpen(false);
  }, []);

  const resetSessionSettings = React.useCallback(() => {
    setSelectedBackdropId(null);
    setCustomBackdropUrl(null);
    setBaseScreenTheme("black");
    setLightsOn(true);
    setUseBackdropAsFrame(false);
    setFrameColorId("black");
    setCaptureFilterId("original");
    setFaceEffects(DEFAULT_FACE_EFFECTS);
    resetResultDecorations();
  }, [resetResultDecorations]);

  const handleGoHome = () => {
    cancelSequence();
    resetSessionSettings();
    setPhotos(createEmptySlots(totalCuts));
    setScreen("intro");
  };

  const handleGoToLayout = () => {
    cancelSequence();
    resetSessionSettings();
    setPhotos(createEmptySlots(totalCuts));
    setScreen("layout");
  };

  const handleStartFromLayout = () => {
    const count = getCutCount(layout);
    cancelSequence();
    resetSessionSettings();
    setPhotos(createEmptySlots(count));
    setScreen("capture");
  };

  const handleSelectBackdrop = (id: BackdropId) => {
    if (id === "custom" && !customBackdropUrl) return;
    setSelectedBackdropId(id);
    setUseBackdropAsFrame(true);
    setDesignFrameId(null);
  };

  const handleTriggerCustomBackdropUpload = () => {
    if (customBackdropUrl) {
      showToast("삭제 후 다시 업로드해 주세요.");
      return;
    }
    customBgInputRef.current?.click();
  };

  const handleCustomBackdropFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    if (customBackdropUrl) {
      showToast("삭제 후 다시 업로드해 주세요.");
      return;
    }

    if (!file.type.startsWith("image/")) {
      showToast("이미지 파일만 선택할 수 있어요.");
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== "string") return;
      setCustomBackdropUrl(reader.result);
      setSelectedBackdropId("custom");
      setUseBackdropAsFrame(true);
    };
    reader.readAsDataURL(file);
  };

  const handleDeleteCustomBackdrop = () => {
    setCustomBackdropUrl(null);
    if (selectedBackdropId === "custom") {
      setSelectedBackdropId(null);
      setUseBackdropAsFrame(false);
    }
  };

  const handleSelectBaseTheme = (theme: "black" | "white") => {
    setSelectedBackdropId(null);
    setBaseScreenTheme(theme);
    setFrameColorId(theme);
    setUseBackdropAsFrame(false);
  };

  const handleSelectFrameColor = (id: FrameColorId) => {
    setFrameColorId(id);
    setUseBackdropAsFrame(false);
    setDesignFrameId(null);
    if (id === "black" || id === "white") {
      setSelectedBackdropId(null);
      setBaseScreenTheme(id);
    }
  };

  const handleSelectDesignFrame = (id: DesignFrameId) => {
    setDesignFrameId((prev) => (prev === id ? null : id));
    setUseBackdropAsFrame(false);
  };

  const handleStartSequence = async () => {
    if (phase !== "idle" || !cameraReady) return;
    unlockAudio();

    const runId = ++runIdRef.current;
    const count = getCutCount(layout);
    const currentPhotos = photos.length === count ? photos : createEmptySlots(count);
    const remainingIndices: number[] = [];
    for (let i = 0; i < count; i++) {
      if (currentPhotos[i] === null) {
        remainingIndices.push(i);
      }
    }

    const isFreshStart = remainingIndices.length === 0 || remainingIndices.length === count;
    const targetIndices =
      remainingIndices.length > 0
        ? remainingIndices
        : Array.from({ length: count }, (_, i) => i);

    if (isFreshStart) {
      resetResultDecorations();
      setPhotos(createEmptySlots(count));
    }
    setPendingRetakeIndex(null);

    for (let step = 0; step < targetIndices.length; step++) {
      const idx = targetIndices[step];
      if (runIdRef.current !== runId) return;

      setPhase("countdown");
      const countdownOk = await runCountdown(timerSeconds, runId);
      if (!countdownOk) return;

      const captured = captureIntoSlot(idx);
      if (!captured) {
        cancelSequence();
        return;
      }

      if (step < targetIndices.length - 1) {
        setPhase("rest");
        const restOk = await waitMs(REST_SECONDS * 1000, runId);
        if (!restOk) return;
      } else {
        const doneOk = await waitMs(560, runId);
        if (!doneOk) return;
      }
    }

    // Automatically navigate to the dedicated result screen after all cuts are done
    setPhase("idle");
    setCountdown(0);
    setScreen("result");
  };

  // Run single-cut retake automatically after returning to the capture screen
  const handleRequestRetake = (slotIndex: number) => {
    if (phase !== "idle") return;
    setPendingRetakeIndex(slotIndex);
    setScreen("capture");
  };

  React.useEffect(() => {
    window.scrollTo(0, 0);
  }, [screen]);

  React.useEffect(() => {
    if (screen !== "capture" || pendingRetakeIndex === null || !cameraReady || phase !== "idle") {
      return;
    }

    const slotIndex = pendingRetakeIndex;
    const runId = ++runIdRef.current;

    const runSingleRetake = async () => {
      unlockAudio();
      setPhase("retake-countdown");
      const countdownOk = await runCountdown(timerSeconds, runId);
      if (!countdownOk) return;

      const captured = captureIntoSlot(slotIndex);
      if (!captured) {
        cancelSequence();
        return;
      }

      const doneOk = await waitMs(560, runId);
      if (!doneOk) return;

      setPhase("idle");
      setCountdown(0);
      setPendingRetakeIndex(null);
      setScreen("result");
    };

    void runSingleRetake();
  }, [
    screen,
    pendingRetakeIndex,
    cameraReady,
    phase,
    timerSeconds,
    runCountdown,
    captureIntoSlot,
    cancelSequence,
    waitMs,
  ]);

  const handleSwapCuts = (fromIndex: number, toIndex: number) => {
    setPhotos((prev) => {
      const next = [...prev];
      const temp = next[fromIndex];
      next[fromIndex] = next[toIndex];
      next[toIndex] = temp;
      return next;
    });
  };

  const handleSelectResultFilter = (id: FilterId) => {
    setCaptureFilterId(id);
    if (id === "film") {
      setPhotos((prev) => prev.map((p) => (p ? { ...p, polaroid: true } : p)));
    } else {
      // Polaroid border applies only when Film filter is selected
      setPhotos((prev) => prev.map((p) => (p ? { ...p, polaroid: false } : p)));
    }
  };

  const handleToggleCutPolaroid = (idx: number) => {
    setPhotos((prev) =>
      prev.map((p, i) => (i === idx && p ? { ...p, polaroid: !p.polaroid } : p))
    );
  };

  const handleToggleAllPolaroid = () => {
    const anyOn = photos.some((p) => Boolean(p?.polaroid));
    setPhotos((prev) => prev.map((p) => (p ? { ...p, polaroid: !anyOn } : p)));
  };

  const handleChangeCutFraming = (index: number, framing: PhotoFraming | null) => {
    setPhotos((prev) => {
      const target = prev[index];
      if (!target) return prev;
      const next = [...prev];
      next[index] = framing ? { ...target, framing } : { ...target, framing: undefined };
      return next;
    });
  };

  const handleRetakeAll = () => {
    cancelSequence();
    resetSessionSettings();
    setPhotos(createEmptySlots(totalCuts));
    setScreen("capture");
  };

  const handleUploadFallbackPhoto = (dataUrl: string, slotIndex?: number) => {
    const lockedFilter = captureFilterRef.current;
    const next = [...photosRef.current];
    const emptyIdx = next.findIndex((item) => item === null);
    const targetIdx =
      typeof slotIndex === "number" && slotIndex >= 0 && slotIndex < next.length
        ? slotIndex
        : pendingRetakeIndex !== null
          ? pendingRetakeIndex
          : emptyIdx !== -1
            ? emptyIdx
            : 0;
    next[targetIdx] = { rawDataUrl: dataUrl, filterId: lockedFilter, takenAt: Date.now() };
    photosRef.current = next;
    setPhotos(next);

    if (next.every((item) => item !== null)) {
      setPhase("idle");
      setCountdown(0);
      setPendingRetakeIndex(null);
      setScreen("result");
    }
  };

  const handleRemoveFallbackPhoto = (slotIndex: number) => {
    const next = [...photosRef.current];
    if (slotIndex < 0 || slotIndex >= next.length) return;
    next[slotIndex] = null;
    photosRef.current = next;
    setPhotos(next);
  };

  const activeFrameBackdropId = useBackdropAsFrame ? selectedBackdropId : null;
  const activeBackdrop = selectedBackdropId
    ? getBackdropConfig(selectedBackdropId, customBackdropUrl)
    : null;

  const buildCompositeExport = React.useCallback(async (): Promise<{
    blob: Blob;
    filename: string;
  }> => {
    const { blob } = await renderCompositeToBlob({
      photos,
      layout,
      frameColorId,
      frameBackdropId: activeFrameBackdropId,
      customBackdropUrl,
      designFrameId,
      filterId: captureFilterId,
      monochrome: resultMonochrome,
      monochromeIntensity: resultMonochromeIntensity,
      adjustments: photoAdjustments,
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
    });
    const filename = `photobooth-${formatFileTimestamp(new Date())}.png`;
    return { blob, filename };
  }, [
    photos,
    layout,
    frameColorId,
    activeFrameBackdropId,
    customBackdropUrl,
    designFrameId,
    captureFilterId,
    resultMonochrome,
    resultMonochromeIntensity,
    photoAdjustments,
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

  const triggerBlobDownload = (blob: Blob, filename: string) => {
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    // Keep object URL alive long enough for iOS/Android mobile download managers to finish reading
    window.setTimeout(() => URL.revokeObjectURL(url), 5000);
  };

  const handleSaveImage = async () => {
    if (isExporting) return;
    setIsExporting(true);
    setIsSaving(true);
    showToast("이미지 저장 중...");
    try {
      const { blob, filename } = await buildCompositeExport();
      triggerBlobDownload(blob, filename);
      showToast("저장 완료!");
    } catch {
      showToast("이미지 저장에 실패했어요.");
    } finally {
      setIsSaving(false);
      setIsExporting(false);
    }
  };

  const handleShareImage = async () => {
    if (isExporting) return;

    const unsupportedMessage = "공유가 지원되지 않습니다. 이미지를 저장한 뒤 공유해주세요.";
    if (typeof navigator === "undefined" || typeof navigator.share !== "function") {
      showToast(unsupportedMessage);
      return;
    }

    setIsExporting(true);
    try {
      const { blob, filename } = await buildCompositeExport();
      const file = new File([blob], filename, { type: "image/png" });

      const canNativeShare =
        typeof navigator.canShare === "function" && navigator.canShare({ files: [file] });

      if (!canNativeShare) {
        showToast(unsupportedMessage);
        return;
      }

      try {
        await navigator.share({
          files: [file],
          title: "네컷 스튜디오",
          text: caption.trim() || "Merry Christmas!",
        });
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") {
          return;
        }
        showToast(unsupportedMessage);
      }
    } catch {
      showToast(unsupportedMessage);
    } finally {
      setIsExporting(false);
    }
  };

  const isBusy = phase !== "idle";
  const activeSlotIndex = React.useMemo(() => {
    if (pendingRetakeIndex !== null) return pendingRetakeIndex;
    const firstEmpty = photos.findIndex((p) => p === null);
    return firstEmpty !== -1 ? firstEmpty : 0;
  }, [pendingRetakeIndex, photos]);

  // SCREEN 1: Wide-angle lens entrance -> click -> welcome!
  if (screen === "intro") {
    return <LensIntro onEnter={() => setScreen("layout")} />;
  }

  // SCREEN 2: Clean minimal frame cutout selection + single "촬영하기" button
  if (screen === "layout") {
    return (
      <LayoutSelectScreen
        selectedLayout={layout}
        onSelectChange={setLayout}
        onStartShooting={handleStartFromLayout}
      />
    );
  }

  // Shared ultra-clean header for Capture & Result screens:
  // Left: transparent cutout logo | Center: biiou-photo | Right: 처음으로
  const studioHeader = (
    <header className="sticky top-0 z-40 border-b border-white/10 bg-[#050507]">
      <div className="mx-auto grid max-w-6xl grid-cols-[1fr_auto_1fr] items-center gap-2 px-4 py-3 sm:px-6">
        <div className="flex items-center min-w-0">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={BRAND_LOGO_URL}
            alt="biiou-photo 로고"
            className="h-7 w-7 sm:h-8 sm:w-8 shrink-0 object-contain brightness-0 invert rotate-[24deg]"
          />
        </div>

        <h1 className="font-script text-4xl sm:text-5xl font-normal tracking-normal text-white whitespace-nowrap leading-none drop-shadow-[0_0_18px_rgba(255,255,255,0.22)]">
          biiou-photo
        </h1>

        <div className="flex items-center justify-end">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={isBusy}
            onClick={() => {
              if (screen === "result") {
                setHomeConfirmOpen(true);
              } else {
                handleGoHome();
              }
            }}
            className="rounded-full text-zinc-300 hover:bg-white/10 hover:text-white text-xs sm:text-sm px-3"
          >
            처음으로
          </Button>
        </div>
      </div>
    </header>
  );

  const toastBanner = toastMessage ? (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed top-20 right-4 sm:right-6 z-[60] max-w-[calc(100vw-2rem)] rounded-full border border-white/15 bg-zinc-900/95 px-4 py-2 text-xs font-medium text-white shadow-2xl backdrop-blur-md"
    >
      {toastMessage}
    </div>
  ) : null;

  // SCREEN 3: Capture screen ONLY (never shows result panel on the same page)
  if (screen === "capture") {
    return (
      <div className="min-h-dvh bg-[#050507] text-zinc-100 flex flex-col">
        <input
          ref={customBgInputRef}
          type="file"
          accept="image/*"
          onChange={handleCustomBackdropFileChange}
          className="hidden"
        />

        {studioHeader}

        <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col items-center justify-center gap-5 px-4 py-4 sm:px-6 sm:py-6">
          {/* Top controls cluster: 5 backdrop circles + custom add/delete + black/white + icon-only light + timer + filter (icon + Original/Warm/Cool) */}
          <div className="flex w-full flex-col items-center gap-3">
            {/* Row 1: 5 default backdrop circles + max 1 custom user backdrop */}
            <div className="flex flex-wrap items-center justify-center gap-2.5 sm:gap-3.5">
              {BACKDROPS.map((backdrop) => {
                const active = selectedBackdropId === backdrop.id;
                return (
                  <button
                    key={backdrop.id}
                    type="button"
                    onClick={() => handleSelectBackdrop(backdrop.id)}
                    aria-label={`${backdrop.label} 배경 선택`}
                    aria-pressed={active}
                    className={cn(
                      "relative size-9 sm:size-11 shrink-0 overflow-hidden rounded-full transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white",
                      active
                        ? "scale-110 ring-2 ring-white ring-offset-2 ring-offset-[#050507]"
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

              <span className="h-5 w-px bg-white/15 mx-0.5" aria-hidden="true" />

              {customBackdropUrl ? (
                <div className="relative shrink-0">
                  <button
                    type="button"
                    onClick={() => handleSelectBackdrop("custom")}
                    aria-label="내 배경 선택"
                    aria-pressed={selectedBackdropId === "custom"}
                    className={cn(
                      "relative size-9 sm:size-11 overflow-hidden rounded-full transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white",
                      selectedBackdropId === "custom"
                        ? "scale-110 ring-2 ring-white ring-offset-2 ring-offset-[#050507]"
                        : "opacity-90 ring-1 ring-white/40 hover:opacity-100"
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
                    className="absolute -top-1 -right-1 flex size-4.5 items-center justify-center rounded-full bg-rose-500 text-white ring-2 ring-[#050507] hover:bg-rose-400"
                  >
                    <X className="size-2.5 stroke-[3]" />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={handleTriggerCustomBackdropUpload}
                  aria-label="배경 추가"
                  className="flex size-9 sm:size-11 items-center justify-center rounded-full border border-dashed border-white/35 bg-white/5 text-zinc-200 transition-all hover:border-white/70 hover:bg-white/10 hover:text-white"
                >
                  <ImagePlus className="size-4" />
                </button>
              )}
            </div>

            {/* Row 2: Base black/white + icon-only light toggle + timer selector + filter icon (Original / Warm / Cool) */}
            <div className="flex flex-wrap items-center justify-center gap-2 sm:gap-2.5">
              {/* Base black / white */}
              <div className="inline-flex items-center gap-0.5 rounded-full border border-white/15 bg-zinc-950 p-0.5">
                <button
                  type="button"
                  onClick={() => handleSelectBaseTheme("black")}
                  aria-label="블랙 배경"
                  aria-pressed={selectedBackdropId === null && baseScreenTheme === "black"}
                  className={cn(
                    "flex size-7 items-center justify-center rounded-full transition-all",
                    selectedBackdropId === null && baseScreenTheme === "black"
                      ? "bg-white/20 ring-1 ring-white"
                      : "hover:bg-white/10"
                  )}
                >
                  <span className="size-3.5 rounded-full bg-black ring-1 ring-zinc-400" />
                </button>
                <button
                  type="button"
                  onClick={() => handleSelectBaseTheme("white")}
                  aria-label="화이트 배경"
                  aria-pressed={selectedBackdropId === null && baseScreenTheme === "white"}
                  className={cn(
                    "flex size-7 items-center justify-center rounded-full transition-all",
                    selectedBackdropId === null && baseScreenTheme === "white"
                      ? "bg-white/20 ring-1 ring-white"
                      : "hover:bg-white/10"
                  )}
                >
                  <span className="size-3.5 rounded-full bg-white ring-1 ring-zinc-300" />
                </button>
              </div>

              {/* Icon-only pure white LED light toggle (no text label) */}
              <button
                type="button"
                onClick={() => setLightsOn((prev) => !prev)}
                aria-label={lightsOn ? "조명 끄기" : "조명 켜기"}
                aria-pressed={lightsOn}
                className={cn(
                  "flex size-8 items-center justify-center rounded-full border transition-all",
                  lightsOn
                    ? "border-white bg-white text-zinc-950 shadow-[0_0_16px_rgba(255,255,255,0.3)]"
                    : "border-white/20 bg-zinc-900 text-zinc-400 hover:text-white"
                )}
              >
                {lightsOn ? (
                  <Lightbulb className="size-4" />
                ) : (
                  <LightbulbOff className="size-4" />
                )}
              </button>

              {/* Timer near backdrop controls */}
              <div className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-zinc-950 px-1.5 py-0.5">
                <Timer className="size-3.5 text-zinc-400 ml-1" />
                {([3, 5] as TimerSeconds[]).map((sec) => (
                  <button
                    key={sec}
                    type="button"
                    disabled={isBusy}
                    onClick={() => setTimerSeconds(sec)}
                    className={cn(
                      "rounded-full px-2.5 py-1 text-[11px] font-semibold transition-all disabled:opacity-50",
                      timerSeconds === sec
                        ? "bg-white text-zinc-950"
                        : "text-zinc-400 hover:text-white"
                    )}
                  >
                    {sec}s
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Black-box photo booth enclosure: pure-white rounded-rectangle LEDs flanking PiP shooting screen */}
          <div className="flex w-full items-stretch justify-center gap-2.5 sm:gap-4 md:gap-5">
            {/* LEFT pure-white LED light */}
            <div
              key={`led-left-${lightsOn ? flashKey : "off"}`}
              aria-hidden="true"
              className={cn(
                "relative w-4 sm:w-8 md:w-10 shrink-0 self-stretch my-2 rounded-2xl sm:rounded-[26px] border transition-all duration-300",
                lightsOn
                  ? "border-white bg-white ring-2 ring-zinc-600/80"
                  : "border-zinc-800 bg-zinc-900 ring-1 ring-zinc-800",
                lightsOn && flashKey > 0 && "strobe-pulse"
              )}
              style={
                lightsOn
                  ? {
                      boxShadow:
                        "0 0 28px 4px rgba(255,255,255,0.55), 0 0 56px 10px rgba(255,255,255,0.2), inset 0 0 14px rgba(255,255,255,0.98)",
                    }
                  : undefined
              }
            />

            {/* CENTER booth stage: exact proportional composite frame centered inside pure black booth */}
            <div className="relative flex min-w-0 flex-1 items-center justify-center overflow-hidden bg-black p-2 sm:p-4">
              <div className="relative z-10 w-full">
                <CameraStage
                  ref={cameraRef}
                  filterId="original"
                  phase={phase}
                  countdown={countdown}
                  flashKey={flashKey}
                  layout={layout}
                  photos={photos}
                  activeSlotIndex={activeSlotIndex}
                  frameBackdropConfig={activeFrameBackdropId ? activeBackdrop : null}
                  baseScreenTheme={baseScreenTheme}
                  onReadyChange={setCameraReady}
                  onUploadPhoto={handleUploadFallbackPhoto}
                  onRemovePhoto={handleRemoveFallbackPhoto}
                  effects={faceEffects}
                />
              </div>
            </div>

            {/* RIGHT pure-white LED light */}
            <div
              key={`led-right-${lightsOn ? flashKey : "off"}`}
              aria-hidden="true"
              className={cn(
                "relative w-4 sm:w-8 md:w-10 shrink-0 self-stretch my-2 rounded-2xl sm:rounded-[26px] border transition-all duration-300",
                lightsOn
                  ? "border-white bg-white ring-2 ring-zinc-600/80"
                  : "border-zinc-800 bg-zinc-900 ring-1 ring-zinc-800",
                lightsOn && flashKey > 0 && "strobe-pulse"
              )}
              style={
                lightsOn
                  ? {
                      boxShadow:
                        "0 0 28px 4px rgba(255,255,255,0.55), 0 0 56px 10px rgba(255,255,255,0.2), inset 0 0 14px rgba(255,255,255,0.98)",
                    }
                  : undefined
              }
            />
          </div>

          <FaceEffectsPanel value={faceEffects} onChange={setFaceEffects} />

          {/* Centered circular shutter icon button ONLY (no text) */}
          <div className="flex items-center justify-center pt-1">
            {isBusy ? (
              <button
                type="button"
                onClick={cancelSequence}
                aria-label="촬영 중단"
                className="flex size-16 sm:size-18 items-center justify-center rounded-full border-4 border-white/80 bg-rose-500 text-white shadow-[0_0_28px_rgba(244,63,94,0.45)] transition-transform hover:scale-105 active:scale-95"
              >
                <Square className="size-6 fill-current" />
              </button>
            ) : (
              <button
                type="button"
                disabled={!cameraReady}
                onClick={handleStartSequence}
                aria-label="촬영 시작"
                className="group flex size-16 sm:size-18 items-center justify-center rounded-full border-4 border-white p-1 shadow-[0_0_30px_rgba(255,255,255,0.28)] transition-all hover:scale-105 active:scale-95 disabled:opacity-40 disabled:hover:scale-100"
              >
                <span className="flex h-full w-full items-center justify-center rounded-full bg-white text-zinc-950 transition-colors group-hover:bg-zinc-200">
                  <Camera className="size-6" />
                </span>
              </button>
            )}
          </div>
        </main>

        <FooterCredit />

        {toastBanner}
      </div>
    );
  }

  // SCREEN 4: Dedicated Result Screen (auto-entered after final shot; NO camera, NO filter change)
  return (
    <div className="min-h-dvh bg-[#050507] text-zinc-100 flex flex-col">
      <input
        ref={customBgInputRef}
        type="file"
        accept="image/*"
        onChange={handleCustomBackdropFileChange}
        className="hidden"
      />

      {studioHeader}

      <main className="mx-auto grid w-full max-w-5xl flex-1 grid-cols-1 gap-6 px-4 py-6 sm:px-6 lg:grid-cols-[minmax(0,1.2fr)_minmax(340px,0.85fr)] lg:items-start">
        {/* Result composite frame + side B&W button + drag/tap cut swap + per-cut retake */}
        <Card className="border-white/10 bg-zinc-950/90 text-zinc-100 shadow-lg">
          <CardContent className="pt-4">
            <FramePreview
              photos={photos}
              layout={layout}
              frameColorId={frameColorId}
              frameBackdropId={activeFrameBackdropId}
              customBackdropUrl={customBackdropUrl}
              designFrameId={designFrameId}
              filterId={captureFilterId}
              monochrome={resultMonochrome}
              monochromeIntensity={resultMonochromeIntensity}
              adjustments={photoAdjustments}
              caption={caption}
              captionFontId={captionFontId}
              captionColorId={captionColorId}
              customCaptionColor={customCaptionColor}
              dateText={dateText}
              showDate={showDate}
              showLogo={showLogo}
              logoColorId={logoColorId}
              customLogoColor={customLogoColor}
              captionPosition={captionPosition}
              datePosition={datePosition}
              onChangeCaptionPosition={setCaptionPosition}
              onChangeDatePosition={setDatePosition}
              onRetakeCut={handleRequestRetake}
              onSwapCuts={handleSwapCuts}
              onChangeCutFraming={handleChangeCutFraming}
              isBusy={isBusy}
            />
          </CardContent>
        </Card>

        {/* Frame customization (NO filter selector here), date erase, save & share */}
        <Card className="border-white/10 bg-zinc-950/90 text-zinc-100 shadow-lg">
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-sm font-bold text-white">
              <Palette className="size-4 text-zinc-400" />
              프레임 꾸미기
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-5">
            {/* Backdrop image circles + max 1 custom upload/delete */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-zinc-400">배경지</span>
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
                    배경 추가
                  </button>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2.5 py-0.5">
                {BACKDROPS.map((backdrop) => {
                  const active = useBackdropAsFrame && selectedBackdropId === backdrop.id;
                  return (
                    <button
                      key={backdrop.id}
                      type="button"
                      onClick={() => handleSelectBackdrop(backdrop.id)}
                      aria-label={`${backdrop.label} 배경지 선택`}
                      className={cn(
                        "relative size-9 shrink-0 overflow-hidden rounded-full transition-all",
                        active
                          ? "scale-110 ring-2 ring-white ring-offset-2 ring-offset-zinc-950"
                          : "opacity-85 ring-1 ring-white/25 hover:opacity-100"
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
                        "relative size-9 shrink-0 overflow-hidden rounded-full transition-all",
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
                      className="absolute -top-1 -right-1 flex size-4 items-center justify-center rounded-full bg-rose-500 text-white ring-2 ring-zinc-950"
                    >
                      <X className="size-2.5 stroke-[3]" />
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* Frame solid colors + 3 design frames (배경지 left completely untouched) */}
            <div className="space-y-3">
              <div className="space-y-2">
                <span className="text-xs font-semibold text-zinc-400">단색 프레임</span>
                <div className="flex flex-wrap items-center gap-2.5 py-0.5">
                  {FRAME_COLORS.map((color) => {
                    const active = !useBackdropAsFrame && !designFrameId && frameColorId === color.id;
                    const isDark = color.id === "black";
                    return (
                      <button
                        key={color.id}
                        type="button"
                        onClick={() => handleSelectFrameColor(color.id)}
                        aria-label={`${color.label} 프레임 선택`}
                        title={color.label}
                        className={cn(
                          "relative flex size-9 shrink-0 items-center justify-center rounded-full transition-all",
                          active
                            ? "scale-110 ring-2 ring-white ring-offset-2 ring-offset-zinc-950"
                            : "opacity-85 ring-1 ring-white/25 hover:opacity-100"
                        )}
                        style={{ backgroundColor: color.swatch }}
                      >
                        {active && (
                          <Check
                            className={cn(
                              "size-4 stroke-[2.5]",
                              isDark ? "text-white" : "text-zinc-900"
                            )}
                          />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2">
                <span className="text-xs font-semibold text-zinc-400">디자인 프레임</span>
                <div className="flex flex-wrap items-center gap-2.5 py-0.5">
                  {DESIGN_FRAMES.map((frame) => {
                    const active = !useBackdropAsFrame && designFrameId === frame.id;
                    return (
                      <button
                        key={frame.id}
                        type="button"
                        onClick={() => handleSelectDesignFrame(frame.id)}
                        aria-label={`${frame.label} 디자인 프레임 선택`}
                        aria-pressed={active}
                        title={frame.label}
                        className={cn(
                          "relative flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-full transition-all",
                          active
                            ? "scale-110 ring-2 ring-white ring-offset-2 ring-offset-zinc-950"
                            : "opacity-90 ring-1 ring-white/25 hover:opacity-100 hover:scale-105"
                        )}
                        style={{ backgroundColor: frame.background }}
                      >
                        {/* Crisp miniature icon reflecting each reference design frame */}
                        {frame.id === "film-strip" && (
                          <svg viewBox="0 0 36 36" className="h-full w-full" aria-hidden="true">
                            <rect x="0" y="0" width="36" height="36" fill="#09090b" />
                            <rect x="10" y="3" width="16" height="13" fill="#ffffff" />
                            <rect x="10" y="20" width="16" height="13" fill="#ffffff" />
                            <rect x="3" y="4" width="3.5" height="4" rx="0.8" fill="#f5f1e8" />
                            <rect x="3" y="12" width="3.5" height="4" rx="0.8" fill="#f5f1e8" />
                            <rect x="3" y="20" width="3.5" height="4" rx="0.8" fill="#f5f1e8" />
                            <rect x="3" y="28" width="3.5" height="4" rx="0.8" fill="#f5f1e8" />
                            <rect x="29.5" y="4" width="3.5" height="4" rx="0.8" fill="#f5f1e8" />
                            <rect x="29.5" y="12" width="3.5" height="4" rx="0.8" fill="#f5f1e8" />
                            <rect x="29.5" y="20" width="3.5" height="4" rx="0.8" fill="#f5f1e8" />
                            <rect x="29.5" y="28" width="3.5" height="4" rx="0.8" fill="#f5f1e8" />
                          </svg>
                        )}
                        {frame.id === "contact-sheet" && (
                          <svg viewBox="0 0 36 36" className="h-full w-full" aria-hidden="true">
                            <rect x="0" y="0" width="36" height="36" fill="#050506" />
                            <rect x="5" y="6" width="11" height="11" fill="#ffffff" />
                            <rect x="20" y="6" width="11" height="11" fill="#ffffff" />
                            <rect x="5" y="20" width="11" height="11" fill="#ffffff" />
                            <rect x="20" y="20" width="11" height="11" fill="#ffffff" />
                            <rect x="17.2" y="8" width="1.4" height="3" fill="#e4e4e7" />
                            <rect x="17.2" y="24" width="1.4" height="3" fill="#e4e4e7" />
                            <rect x="2" y="10" width="1.4" height="3" fill="#e4e4e7" />
                            <rect x="32.6" y="22" width="1.4" height="3" fill="#e4e4e7" />
                          </svg>
                        )}
                        {frame.id === "polaroid-collage" && (
                          <svg viewBox="0 0 36 36" className="h-full w-full" aria-hidden="true">
                            <rect x="0" y="0" width="36" height="36" fill="#e4e4df" />
                            <g transform="rotate(-7 13 15)">
                              <rect x="5" y="6" width="14" height="18" fill="#ffffff" stroke="#d4d4d0" strokeWidth="0.6" />
                              <rect x="6.5" y="7.5" width="11" height="12.5" fill="#27272a" />
                            </g>
                            <g transform="rotate(6 23 20)">
                              <rect x="16" y="11" width="14" height="18" fill="#ffffff" stroke="#d4d4d0" strokeWidth="0.6" />
                              <rect x="17.5" y="12.5" width="11" height="12.5" fill="#3f3f46" />
                            </g>
                          </svg>
                        )}
                        {active && (
                          <span className="absolute inset-0 flex items-center justify-center bg-black/25">
                            <Check className="size-4 text-white stroke-[2.8] drop-shadow" />
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Filter selection (Original / Warm / Cool / Film + B&W icon toggle) */}
            <div className="space-y-2.5">
              <span className="flex items-center gap-1 text-xs font-semibold text-zinc-400">
                <SlidersHorizontal className="size-3.5" />
                필터
              </span>
              <div className="flex flex-wrap items-center gap-2">
                {FILTERS.map((filter) => {
                  const active = captureFilterId === filter.id;
                  return (
                    <button
                      key={filter.id}
                      type="button"
                      onClick={() => handleSelectResultFilter(filter.id)}
                      aria-pressed={active}
                      className={cn(
                        "rounded-full border px-3.5 py-1 text-xs font-medium transition-all",
                        active
                          ? "border-white bg-white text-zinc-950"
                          : "border-white/15 bg-white/5 text-zinc-300 hover:border-white/35"
                      )}
                    >
                      {filter.label}
                    </button>
                  );
                })}

                {/* B&W icon toggle moved inside the filter section */}
                <button
                  type="button"
                  onClick={() => setResultMonochrome((prev) => !prev)}
                  aria-label="흑백 전환"
                  aria-pressed={resultMonochrome}
                  title="흑백"
                  className={cn(
                    "flex size-7 items-center justify-center rounded-full border transition-all",
                    resultMonochrome
                      ? "border-white bg-white text-zinc-950 shadow-[0_0_14px_rgba(255,255,255,0.28)]"
                      : "border-white/15 bg-white/5 text-zinc-300 hover:border-white/35 hover:text-white"
                  )}
                >
                  <Contrast className="size-3.5" />
                </button>
              </div>

              {/* B&W intensity slider shown only when B&W is active */}
              {resultMonochrome && (
                <div className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2">
                  <span className="shrink-0 text-[11px] font-semibold text-zinc-300">
                    흑백 강도
                  </span>
                  <input
                    type="range"
                    min={10}
                    max={100}
                    step={5}
                    value={resultMonochromeIntensity}
                    onChange={(e) => setResultMonochromeIntensity(Number(e.target.value))}
                    aria-label="흑백 강도"
                    className="h-1.5 flex-1 cursor-pointer accent-white"
                  />
                  <span className="w-9 text-right font-mono text-[11px] tabular-nums text-white">
                    {resultMonochromeIntensity}%
                  </span>
                </div>
              )}

              {/* Per-cut Polaroid border toggle: ONLY shown when Film filter is selected */}
              {captureFilterId === "film" && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] font-semibold text-zinc-300 mr-1">
                      폴라로이드 테두리
                    </span>
                    {photos.map((photo, idx) => {
                      if (!photo) return null;
                      const active = Boolean(photo.polaroid);
                      return (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => handleToggleCutPolaroid(idx)}
                          aria-label={`${idx + 1}번 사진 폴라로이드 테두리 ${active ? "끄기" : "켜기"}`}
                          aria-pressed={active}
                          className={cn(
                            "flex size-6 items-center justify-center rounded-full border text-[11px] font-semibold transition-all",
                            active
                              ? "border-white bg-white text-zinc-950"
                              : "border-white/20 bg-white/5 text-zinc-400 hover:border-white/40 hover:text-white"
                          )}
                        >
                          {idx + 1}
                        </button>
                      );
                    })}
                  </div>
                  <button
                    type="button"
                    onClick={handleToggleAllPolaroid}
                    className="rounded-full border border-white/15 bg-white/5 px-2.5 py-0.5 text-[10px] font-medium text-zinc-300 hover:border-white/35 hover:text-white"
                  >
                    {photos.some((p) => Boolean(p?.polaroid)) ? "전체 끄기" : "전체 켜기"}
                  </button>
                </div>
              )}
            </div>

            {/* Minimal icon-only photo tone adjustments (brightness, contrast, saturation, warmth) */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  {(
                    [
                      { key: "brightness", label: "밝기", Icon: Sun },
                      { key: "contrast", label: "대비", Icon: Contrast },
                      { key: "saturate", label: "채도", Icon: Droplet },
                      { key: "warmth", label: "색온도", Icon: Thermometer },
                    ] as const
                  ).map(({ key, label, Icon }) => {
                    const isSelected = activeAdjustKey === key;
                    const isModified = photoAdjustments[key] !== 0;
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() =>
                          setActiveAdjustKey((prev) => (prev === key ? null : key))
                        }
                        aria-label={label}
                        title={label}
                        aria-pressed={isSelected}
                        className={cn(
                          "relative flex size-8 items-center justify-center rounded-full border transition-all",
                          isSelected
                            ? "border-white bg-white text-zinc-950"
                            : isModified
                              ? "border-white/50 bg-white/10 text-white"
                              : "border-white/15 bg-white/5 text-zinc-400 hover:border-white/35 hover:text-white"
                        )}
                      >
                        <Icon className="size-3.5" />
                        {isModified && !isSelected && (
                          <span className="absolute top-1 right-1 size-1.5 rounded-full bg-white" />
                        )}
                      </button>
                    );
                  })}
                </div>

                {(photoAdjustments.brightness !== 0 ||
                  photoAdjustments.contrast !== 0 ||
                  photoAdjustments.saturate !== 0 ||
                  photoAdjustments.warmth !== 0) && (
                  <button
                    type="button"
                    onClick={() => setPhotoAdjustments(DEFAULT_PHOTO_ADJUSTMENTS)}
                    aria-label="색감 초기화"
                    title="초기화"
                    className="flex size-7 items-center justify-center rounded-full text-zinc-400 hover:bg-white/10 hover:text-white"
                  >
                    <RotateCcw className="size-3" />
                  </button>
                )}
              </div>

              {activeAdjustKey && (
                <div className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2">
                  <input
                    type="range"
                    min={-50}
                    max={50}
                    step={2}
                    value={photoAdjustments[activeAdjustKey]}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      setPhotoAdjustments((prev) => ({ ...prev, [activeAdjustKey]: val }));
                    }}
                    aria-label={activeAdjustKey}
                    className="h-1.5 flex-1 cursor-pointer accent-white"
                  />
                  <span className="w-8 text-right font-mono text-[11px] tabular-nums text-zinc-300">
                    {photoAdjustments[activeAdjustKey] > 0
                      ? `+${photoAdjustments[activeAdjustKey]}`
                      : photoAdjustments[activeAdjustKey]}
                  </span>
                </div>
              )}
            </div>

            {/* Free-text settings (merged caption + date + font + color) */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="frame-caption"
                  className="flex items-center gap-1 text-xs font-semibold text-zinc-400"
                >
                  <Type className="size-3.5" />
                  자유 문구 설정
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
                placeholder="문구 입력 (최대 20자)"
                className="h-10 rounded-xl border-white/15 bg-white/5 text-white placeholder:text-zinc-500 text-sm"
              />

              {/* Font selector (B rendered in each font) */}
              <div className="flex flex-wrap items-center gap-1.5">
                {CAPTION_FONTS.map((font) => {
                  const active = captionFontId === font.id;
                  return (
                    <button
                      key={font.id}
                      type="button"
                      onClick={() => setCaptionFontId(font.id)}
                      aria-label={`폰트 ${font.label}`}
                      title={font.label}
                      aria-pressed={active}
                      style={{ fontFamily: font.fontFamily }}
                      className={cn(
                        "flex size-8 items-center justify-center rounded-lg border text-sm font-semibold transition-all",
                        font.previewClass,
                        active
                          ? "border-white bg-white text-zinc-950"
                          : "border-white/15 bg-white/5 text-zinc-300 hover:border-white/35"
                      )}
                    >
                      B
                    </button>
                  );
                })}
              </div>

              {/* Text color selector (small circular swatches + Palette button) */}
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  {CAPTION_COLORS.map((c) => {
                    const active = captionColorId === c.id;
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => {
                          setCaptionColorId(c.id);
                          setColorPaletteOpen(false);
                        }}
                        aria-label={`문구 색상 ${c.label}`}
                        title={c.label}
                        aria-pressed={active}
                        className={cn(
                          "size-6 shrink-0 rounded-full transition-all",
                          active
                            ? "scale-110 ring-2 ring-white ring-offset-2 ring-offset-zinc-950"
                            : "opacity-85 ring-1 ring-white/25 hover:opacity-100"
                        )}
                        style={{ background: c.swatch }}
                      />
                    );
                  })}

                  <button
                    type="button"
                    onClick={() => {
                      setCaptionColorId("custom");
                      setColorPaletteOpen((prev) => !prev);
                    }}
                    aria-label="사용자 지정 색상 팔레트"
                    title="직접 색상 선택"
                    aria-pressed={captionColorId === "custom"}
                    className={cn(
                      "flex size-6 shrink-0 items-center justify-center rounded-full border transition-all",
                      captionColorId === "custom"
                        ? "scale-110 border-white ring-2 ring-white ring-offset-2 ring-offset-zinc-950"
                        : "border-white/25 bg-white/10 text-zinc-200 hover:border-white/50 hover:text-white"
                    )}
                    style={
                      captionColorId === "custom"
                        ? { backgroundColor: customCaptionColor }
                        : undefined
                    }
                  >
                    <Palette
                      className={cn(
                        "size-3.5",
                        captionColorId === "custom" ? "text-white drop-shadow" : ""
                      )}
                    />
                  </button>
                </div>

                {colorPaletteOpen && (
                  <CustomColorPalette
                    color={customCaptionColor}
                    onChange={(hex) => {
                      setCustomCaptionColor(hex);
                      setCaptionColorId("custom");
                    }}
                    onClose={() => setColorPaletteOpen(false)}
                  />
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <span className="flex items-center gap-1.5 text-xs text-zinc-400">
                  <Calendar className="size-3.5" />
                  {showDate ? (
                    <span className="font-mono font-medium text-zinc-200">
                      {dateText || "YYYY.MM.DD"}
                    </span>
                  ) : (
                    <span className="text-zinc-500">날짜 삭제됨</span>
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
                    날짜 넣기
                  </Button>
                )}
              </div>
            </div>

            {/* Logo settings: custom color + delete/restore + clear both */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-zinc-400">로고 설정</span>
                <div className="flex items-center gap-1.5">
                  {(showLogo || showDate) && (
                    <Button
                      type="button"
                      size="xs"
                      variant="ghost"
                      onClick={() => {
                        setShowLogo(false);
                        setShowDate(false);
                        setLogoPaletteOpen(false);
                      }}
                      className="rounded-full text-zinc-400 hover:bg-white/10 hover:text-white text-[11px]"
                    >
                      모두 지우기
                    </Button>
                  )}
                  {showLogo ? (
                    <Button
                      type="button"
                      size="xs"
                      variant="outline"
                      onClick={() => {
                        setShowLogo(false);
                        setLogoPaletteOpen(false);
                      }}
                      className="rounded-full border-white/20 bg-white/5 text-zinc-200 hover:bg-rose-500/20 hover:border-rose-400/50 hover:text-rose-200 gap-1"
                    >
                      <Trash2 className="size-3" />
                      로고 삭제
                    </Button>
                  ) : (
                    <Button
                      type="button"
                      size="xs"
                      variant="secondary"
                      onClick={() => setShowLogo(true)}
                      className="rounded-full bg-white text-zinc-950 hover:bg-zinc-200 gap-1"
                    >
                      로고 다시 넣기
                    </Button>
                  )}
                </div>
              </div>

              {showLogo && (
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    {CAPTION_COLORS.map((c) => {
                      const active = logoColorId === c.id;
                      return (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => {
                            setLogoColorId(c.id);
                            setLogoPaletteOpen(false);
                          }}
                          aria-label={`로고 색상 ${c.label}`}
                          title={c.label}
                          aria-pressed={active}
                          className={cn(
                            "size-6 shrink-0 rounded-full transition-all",
                            active
                              ? "scale-110 ring-2 ring-white ring-offset-2 ring-offset-zinc-950"
                              : "opacity-85 ring-1 ring-white/25 hover:opacity-100"
                          )}
                          style={{ background: c.swatch }}
                        />
                      );
                    })}

                    <button
                      type="button"
                      onClick={() => {
                        setLogoColorId("custom");
                        setLogoPaletteOpen((prev) => !prev);
                      }}
                      aria-label="로고 사용자 지정 색상 팔레트"
                      title="직접 색상 선택"
                      aria-pressed={logoColorId === "custom"}
                      className={cn(
                        "flex size-6 shrink-0 items-center justify-center rounded-full border transition-all",
                        logoColorId === "custom"
                          ? "scale-110 border-white ring-2 ring-white ring-offset-2 ring-offset-zinc-950"
                          : "border-white/25 bg-white/10 text-zinc-200 hover:border-white/50 hover:text-white"
                      )}
                      style={
                        logoColorId === "custom"
                          ? { backgroundColor: customLogoColor }
                          : undefined
                      }
                    >
                      <Palette
                        className={cn(
                          "size-3.5",
                          logoColorId === "custom" ? "text-white drop-shadow" : ""
                        )}
                      />
                    </button>
                  </div>

                  {logoPaletteOpen && (
                    <CustomColorPalette
                      color={customLogoColor}
                      onChange={(hex) => {
                        setCustomLogoColor(hex);
                        setLogoColorId("custom");
                      }}
                      onClose={() => setLogoPaletteOpen(false)}
                    />
                  )}
                </div>
              )}
            </div>

            <Button
              type="button"
              variant="ghost"
              onClick={() => setRetakeConfirmOpen(true)}
              className="h-10 rounded-xl text-zinc-400 hover:bg-white/10 hover:text-white gap-1.5 text-xs"
            >
              <RotateCcw className="size-3.5" />
              전체 다시 촬영하기
            </Button>

            {/* Privacy notice */}
            <div className="flex items-center justify-center gap-1.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 px-3 py-2 text-[11px] font-medium text-emerald-300">
              <ShieldCheck className="size-3.5 shrink-0" />
              <span>사진은 외부로 전송되지 않습니다</span>
            </div>
          </CardContent>
        </Card>
      </main>

      {/* Bottom sticky action bar for Save & Share */}
      <div className="sticky bottom-0 z-30 border-t border-white/10 bg-[#050507] px-4 py-3 sm:px-6">
        <div className="mx-auto grid max-w-5xl grid-cols-2 gap-2.5">
          <Button
            type="button"
            size="lg"
            disabled={isExporting}
            onClick={handleSaveImage}
            className="h-11 rounded-xl bg-white text-zinc-950 hover:bg-zinc-200 font-semibold"
          >
            <Download className="size-4" />
            {isSaving ? "저장 중..." : "이미지 저장"}
          </Button>
          <Button
            type="button"
            size="lg"
            variant="outline"
            disabled={isExporting}
            onClick={handleShareImage}
            className="h-11 rounded-xl border-white/20 bg-white/5 text-white hover:bg-white/10 font-semibold"
          >
            <Share2 className="size-4" />
            공유하기
          </Button>
        </div>
      </div>

      <FooterCredit />

      {toastBanner}

      <Dialog open={retakeConfirmOpen} onOpenChange={setRetakeConfirmOpen}>
        <DialogContent className="sm:max-w-sm border-white/15 bg-zinc-950 text-zinc-100">
          <DialogHeader>
            <DialogTitle className="text-base font-bold text-white">
              전체 다시 촬영하기
            </DialogTitle>
            <DialogDescription className="text-sm text-zinc-300 pt-1">
              {photos.filter(Boolean).length || totalCuts}장의 사진은 되돌릴 수 없습니다. 다시
              촬영하시겠습니까?
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2 sm:gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setRetakeConfirmOpen(false)}
              className="border-white/20 bg-white/5 text-white hover:bg-white/10"
            >
              취소
            </Button>
            <Button
              type="button"
              onClick={() => {
                setRetakeConfirmOpen(false);
                handleRetakeAll();
              }}
              className="bg-rose-500 text-white hover:bg-rose-400"
            >
              다시 촬영하기
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={homeConfirmOpen} onOpenChange={setHomeConfirmOpen}>
        <DialogContent className="sm:max-w-sm border-white/15 bg-zinc-950 text-zinc-100">
          <DialogHeader>
            <DialogTitle className="text-base font-bold text-white">
              처음으로 돌아가기
            </DialogTitle>
            <DialogDescription className="text-sm text-zinc-300 pt-1">
              {photos.filter(Boolean).length || totalCuts}장의 사진은 되돌릴 수 없습니다.
              처음으로 돌아가시겠습니까?
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2 sm:gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setHomeConfirmOpen(false)}
              className="border-white/20 bg-white/5 text-white hover:bg-white/10"
            >
              취소
            </Button>
            <Button
              type="button"
              onClick={() => {
                setHomeConfirmOpen(false);
                handleGoToLayout();
              }}
              className="bg-rose-500 text-white hover:bg-rose-400"
            >
              처음으로
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
