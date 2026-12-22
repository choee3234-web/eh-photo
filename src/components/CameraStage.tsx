"use client";

import * as React from "react";
import { Camera, CameraOff, Plus, RefreshCw, Upload, X } from "lucide-react";
import { cn } from "cn";

import { Button } from "@/components/ui/button";
import { getCompositeDimensions, getSlotRects } from "@/lib/canvas-renderer";
import {
  applyFaceEffects,
  detectFacesOnce,
  type FaceEffectsConfig,
  getEffectsStatus,
  getTrackedFaces,
  hasActiveEffects,
  startLoadingLandmarker,
  trackFaces,
  waitForLandmarker,
} from "@/lib/face-effects";
import { drawFilteredMedia } from "@/lib/filters";
import {
  type BackdropConfig,
  type BoothPhase,
  BRAND_LOGO_URL,
  type CapturedPhoto,
  type FilterId,
  type LayoutType,
} from "@/lib/photobooth";

export interface CameraStageHandle {
  /** Captures a high-resolution mirrored frame (raw color, paired with shot filterId). */
  captureRawFrame: () => string | null;
}

interface CameraStageProps {
  filterId: FilterId;
  phase: BoothPhase;
  countdown: number;
  flashKey: number;
  layout: LayoutType;
  photos: (CapturedPhoto | null)[];
  activeSlotIndex: number;
  frameBackdropConfig: BackdropConfig | null;
  baseScreenTheme: "black" | "white";
  onReadyChange: (ready: boolean) => void;
  onUploadPhoto?: (dataUrl: string, slotIndex?: number) => void;
  onRemovePhoto?: (slotIndex: number) => void;
  /** Optional live face stickers + beauty (baked into preview, capture and uploads). */
  effects?: FaceEffectsConfig;
}

type CameraStatus = "initializing" | "ready" | "error";

// Captured originals keep native camera / photo detail (cover-cropped to the EXACT active slot aspect),
// capped to protect mobile canvas memory. Never upscaled beyond the native pixels.
const MAX_CAPTURE_DIM = 1920;
const MIN_CAPTURE_WIDTH = 1080;

function getCaptureSize(
  sourceWidth: number,
  sourceHeight: number,
  targetAspect: number
): { w: number; h: number } {
  const safeAspect = targetAspect > 0 ? targetAspect : 4 / 3;
  const srcAspect = sourceWidth / sourceHeight;
  const nativeW = srcAspect > safeAspect ? sourceHeight * safeAspect : sourceWidth;
  let w = 2 * Math.round(Math.max(MIN_CAPTURE_WIDTH, nativeW) / 2);
  let h = 2 * Math.round(w / safeAspect / 2);

  // Cap largest dimension so tall portrait slots (e.g. diagonal2/grid3x3) stay within canvas memory limits
  if (Math.max(w, h) > MAX_CAPTURE_DIM) {
    const scale = MAX_CAPTURE_DIM / Math.max(w, h);
    w = 2 * Math.round((w * scale) / 2);
    h = 2 * Math.round((h * scale) / 2);
  }
  return { w, h };
}

function getPreviewSize(targetAspect: number): { w: number; h: number } {
  const safeAspect = targetAspect > 0 ? targetAspect : 4 / 3;
  if (safeAspect >= 1) {
    const w = 960;
    return { w, h: Math.max(2, Math.round(w / safeAspect)) };
  }
  const h = 960;
  return { w: Math.max(2, Math.round(h * safeAspect)), h };
}

export const CameraStage = React.forwardRef<CameraStageHandle, CameraStageProps>(
  function CameraStage(
    {
      filterId,
      phase,
      countdown,
      flashKey,
      layout,
      photos,
      activeSlotIndex,
      frameBackdropConfig,
      baseScreenTheme,
      onReadyChange,
      onUploadPhoto,
      onRemovePhoto,
      effects,
    },
    ref
  ) {
    const videoRef = React.useRef<HTMLVideoElement | null>(null);
    const canvasRef = React.useRef<HTMLCanvasElement | null>(null);
    const streamRef = React.useRef<MediaStream | null>(null);
    const fileInputRef = React.useRef<HTMLInputElement | null>(null);
    const uploadTargetIndexRef = React.useRef<number | null>(null);
    const filterIdRef = React.useRef<FilterId>(filterId);
    const effectsRef = React.useRef<FaceEffectsConfig | undefined>(effects);

    const [status, setStatus] = React.useState<CameraStatus>("initializing");
    const [errorMessage, setErrorMessage] = React.useState<string>("");
    const [retryCount, setRetryCount] = React.useState<number>(0);
    const [isUploading, setIsUploading] = React.useState<boolean>(false);

    // Exact composite frame geometry & slot rects (100% shared with final rendered PNG!)
    const dims = React.useMemo(() => getCompositeDimensions(layout), [layout]);
    const slotRects = React.useMemo(() => getSlotRects(layout, dims), [layout, dims]);
    const activeSlotRect = slotRects[activeSlotIndex] ?? slotRects[0];
    const activeSlotAspect = activeSlotRect
      ? activeSlotRect.w / activeSlotRect.h
      : 4 / 3;
    const activeSlotAspectRef = React.useRef<number>(activeSlotAspect);
    const previewSize = React.useMemo(
      () => getPreviewSize(activeSlotAspect),
      [activeSlotAspect]
    );

    React.useEffect(() => {
      activeSlotAspectRef.current = activeSlotAspect;
    }, [activeSlotAspect]);

    React.useEffect(() => {
      filterIdRef.current = filterId;
    }, [filterId]);

    React.useEffect(() => {
      effectsRef.current = effects;
      // Lazy-load the face model only once an effect is actually requested
      if (effects && hasActiveEffects(effects)) startLoadingLandmarker();
    }, [effects]);

    React.useEffect(() => {
      onReadyChange(status === "ready");
    }, [status, onReadyChange]);

    // Expose frame capture method to parent orchestrator
    React.useImperativeHandle(ref, () => ({
      captureRawFrame() {
        const video = videoRef.current;
        if (!video || video.readyState < 2 || video.videoWidth === 0 || video.videoHeight === 0) {
          return null;
        }

        const { w: CAPTURE_WIDTH, h: CAPTURE_HEIGHT } = getCaptureSize(
          video.videoWidth,
          video.videoHeight,
          activeSlotAspectRef.current
        );
        const offscreen = document.createElement("canvas");
        offscreen.width = CAPTURE_WIDTH;
        offscreen.height = CAPTURE_HEIGHT;
        const ctx = offscreen.getContext("2d", { willReadFrequently: true });
        if (!ctx) return null;

        // Capture mirrored raw frame so preview & final image always match left-right direction
        drawFilteredMedia(ctx, video, {
          dx: 0,
          dy: 0,
          dw: CAPTURE_WIDTH,
          dh: CAPTURE_HEIGHT,
          filterId: "original",
          mirrored: true,
          sourceWidth: video.videoWidth,
          sourceHeight: video.videoHeight,
        });

        // Bake stickers / beauty into the mirrored raw frame so the saved photo and final PNG
        // match the preview. Uses recent preview landmarks, else one quick detection pass.
        const cfg = effectsRef.current;
        if (cfg && hasActiveEffects(cfg) && getEffectsStatus() === "ready") {
          let faces = getTrackedFaces(800);
          if (faces.length === 0) faces = detectFacesOnce(offscreen);
          applyFaceEffects(ctx, CAPTURE_WIDTH, CAPTURE_HEIGHT, faces, cfg);
        }

        return offscreen.toDataURL("image/jpeg", 0.96);
      },
    }));

    // Initialize / restart camera stream (PC webcam & mobile front camera)
    React.useEffect(() => {
      let cancelled = false;

      const stopStream = () => {
        if (streamRef.current) {
          streamRef.current.getTracks().forEach((track) => track.stop());
          streamRef.current = null;
        }
      };

      const startCamera = async () => {
        setStatus("initializing");
        setErrorMessage("");
        stopStream();

        if (
          typeof navigator === "undefined" ||
          !navigator.mediaDevices ||
          !navigator.mediaDevices.getUserMedia
        ) {
          if (!cancelled) {
            setStatus("error");
            setErrorMessage(
              "이 브라우저에서는 카메라를 열 수 없어요. 아래 사진 불러오기로 계속 진행해 주세요."
            );
          }
          return;
        }

        const constraintAttempts: MediaStreamConstraints[] = [
          {
            video: {
              facingMode: { ideal: "user" },
              width: { ideal: 1280 },
              height: { ideal: 960 },
            },
            audio: false,
          },
          {
            video: { facingMode: "user" },
            audio: false,
          },
          {
            video: true,
            audio: false,
          },
        ];

        let stream: MediaStream | null = null;
        let lastError: unknown = null;

        for (const constraints of constraintAttempts) {
          try {
            stream = await navigator.mediaDevices.getUserMedia(constraints);
            break;
          } catch (err) {
            lastError = err;
            if (
              err instanceof DOMException &&
              (err.name === "NotAllowedError" ||
                err.name === "PermissionDeniedError" ||
                err.name === "SecurityError")
            ) {
              break;
            }
          }
        }

        if (cancelled) {
          stream?.getTracks().forEach((track) => track.stop());
          return;
        }

        if (!stream) {
          setStatus("error");
          if (lastError instanceof DOMException) {
            if (
              lastError.name === "NotAllowedError" ||
              lastError.name === "PermissionDeniedError"
            ) {
              setErrorMessage(
                "카메라 권한이 거부되었습니다. 권한을 허용하거나 사진 불러오기로 계속할 수 있어요."
              );
            } else if (
              lastError.name === "NotFoundError" ||
              lastError.name === "DevicesNotFoundError"
            ) {
              setErrorMessage(
                "연결된 카메라를 찾을 수 없어요. 연결을 확인하거나 사진 불러오기로 계속할 수 있어요."
              );
            } else if (
              lastError.name === "NotReadableError" ||
              lastError.name === "TrackStartError"
            ) {
              setErrorMessage(
                "다른 앱이 카메라를 사용 중입니다. 해당 앱을 닫거나 사진 불러오기로 계속해 주세요."
              );
            } else {
              setErrorMessage(
                "카메라를 시작할 수 없어요. 권한을 확인하거나 사진 불러오기로 계속해 주세요."
              );
            }
          } else {
            setErrorMessage(
              "카메라를 시작할 수 없어요. 권한을 확인하거나 사진 불러오기로 계속해 주세요."
            );
          }
          return;
        }

        streamRef.current = stream;

        const video = videoRef.current;
        if (video) {
          video.srcObject = stream;
          try {
            await video.play();
          } catch {
            // Some browsers start playback after loadedmetadata
          }
        }

        if (!cancelled) {
          setStatus("ready");
        }
      };

      void startCamera();

      return () => {
        cancelled = true;
        stopStream();
      };
    }, [retryCount]);

    // Real-time mirrored & filtered preview loop on HTML5 Canvas
    React.useEffect(() => {
      let rafId = 0;
      let work: HTMLCanvasElement | null = null;

      // Separate work canvas so the plain (no-effects) preview path stays untouched
      const drawWithEffects = (
        ctx: CanvasRenderingContext2D,
        canvas: HTMLCanvasElement,
        video: HTMLVideoElement
      ): boolean => {
        const cfg = effectsRef.current;
        if (!cfg || !hasActiveEffects(cfg) || getEffectsStatus() !== "ready") return false;
        try {
          if (!work) work = document.createElement("canvas");
          if (work.width !== canvas.width || work.height !== canvas.height) {
            work.width = canvas.width;
            work.height = canvas.height;
          }
          const wctx = work.getContext("2d", { willReadFrequently: true });
          if (!wctx) return false;
          drawFilteredMedia(wctx, video, {
            dx: 0,
            dy: 0,
            dw: work.width,
            dh: work.height,
            filterId: filterIdRef.current,
            mirrored: true,
            sourceWidth: video.videoWidth,
            sourceHeight: video.videoHeight,
          });
          trackFaces(work);
          applyFaceEffects(wctx, work.width, work.height, getTrackedFaces(400), cfg);
          ctx.drawImage(work, 0, 0);
          return true;
        } catch {
          return false;
        }
      };

      const renderFrame = () => {
        const video = videoRef.current;
        const canvas = canvasRef.current;

        if (
          video &&
          canvas &&
          video.readyState >= 2 &&
          video.videoWidth > 0 &&
          video.videoHeight > 0
        ) {
          const ctx = canvas.getContext("2d");
          const handled = ctx ? drawWithEffects(ctx, canvas, video) : false;
          if (ctx && !handled) {
            drawFilteredMedia(ctx, video, {
              dx: 0,
              dy: 0,
              dw: canvas.width,
              dh: canvas.height,
              filterId: filterIdRef.current,
              mirrored: true,
              sourceWidth: video.videoWidth,
              sourceHeight: video.videoHeight,
            });
          }
        }

        rafId = window.requestAnimationFrame(renderFrame);
      };

      rafId = window.requestAnimationFrame(renderFrame);
      return () => window.cancelAnimationFrame(rafId);
    }, []);

    const openFilePicker = (targetSlotIndex: number | null) => {
      uploadTargetIndexRef.current = targetSlotIndex;
      fileInputRef.current?.click();
    };

    const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      const targetSlot = uploadTargetIndexRef.current;
      uploadTargetIndexRef.current = null;
      e.target.value = "";
      if (!file || !onUploadPhoto) return;

      const resolvedIdx =
        targetSlot !== null ? targetSlot : activeSlotIndex;
      const targetRect = slotRects[resolvedIdx] ?? activeSlotRect;
      const targetAspect = targetRect ? targetRect.w / targetRect.h : activeSlotAspectRef.current;

      setIsUploading(true);
      const reader = new FileReader();
      reader.onerror = () => setIsUploading(false);
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => setIsUploading(false);
        img.onload = () => {
          const { w: CAPTURE_WIDTH, h: CAPTURE_HEIGHT } = getCaptureSize(
            img.naturalWidth || img.width,
            img.naturalHeight || img.height,
            targetAspect
          );
          const offscreen = document.createElement("canvas");
          offscreen.width = CAPTURE_WIDTH;
          offscreen.height = CAPTURE_HEIGHT;
          const ctx = offscreen.getContext("2d");
          if (!ctx) {
            setIsUploading(false);
            return;
          }

          drawFilteredMedia(ctx, img, {
            dx: 0,
            dy: 0,
            dw: CAPTURE_WIDTH,
            dh: CAPTURE_HEIGHT,
            filterId: "original",
            mirrored: false,
            sourceWidth: img.naturalWidth || img.width,
            sourceHeight: img.naturalHeight || img.height,
          });
          const finish = () => {
            setIsUploading(false);
            onUploadPhoto(
              offscreen.toDataURL("image/jpeg", 0.96),
              targetSlot !== null ? targetSlot : undefined
            );
          };
          const cfg = effectsRef.current;
          if (!cfg || !hasActiveEffects(cfg)) {
            finish();
            return;
          }
          // Never block the upload: wait briefly for the model, else keep the plain photo
          startLoadingLandmarker();
          void waitForLandmarker(4000).then((ok) => {
            if (ok) {
              try {
                applyFaceEffects(
                  ctx,
                  CAPTURE_WIDTH,
                  CAPTURE_HEIGHT,
                  detectFacesOnce(offscreen),
                  cfg
                );
              } catch {
                // keep plain photo
              }
            }
            finish();
          });
        };
        if (typeof reader.result === "string") {
          img.src = reader.result;
        } else {
          setIsUploading(false);
        }
      };
      reader.readAsDataURL(file);
    };

    const isLightFrame = frameBackdropConfig
      ? frameBackdropConfig.isLight
      : baseScreenTheme === "white";

    const renderSlotContent = (idx: number, style: React.CSSProperties) => {
      const isActive = idx === activeSlotIndex;
      const captured = photos[idx];

      return (
        <div
          key={idx}
          style={style}
          className={cn(
            "absolute overflow-hidden",
            isLightFrame ? "bg-zinc-200/80" : "bg-zinc-900",
            isActive && "ring-2 ring-white/85 z-10"
          )}
        >
          {isActive ? (
            <canvas
              ref={canvasRef}
              width={previewSize.w}
              height={previewSize.h}
              className={cn(
                "block h-full w-full object-cover transition-opacity duration-300",
                status === "ready" ? "opacity-100" : "opacity-0"
              )}
            />
          ) : captured ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={captured.rawDataUrl}
              alt={`${idx + 1}번 촬영 컷`}
              className="block h-full w-full object-cover"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center font-mono text-xs sm:text-sm font-semibold text-zinc-500">
              0{idx + 1}
            </div>
          )}
        </div>
      );
    };

    const logoMark = (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={BRAND_LOGO_URL}
        alt=""
        aria-hidden="true"
        draggable={false}
        className={cn(
          "pointer-events-none select-none object-contain rotate-[24deg]",
          isLightFrame ? "opacity-85" : "brightness-0 invert opacity-90"
        )}
      />
    );

    const renderLiveFrame = () => {
      const containerMaxWidth =
        layout === "strip"
          ? "max-w-[180px] sm:max-w-[205px]"
          : "max-w-[270px] sm:max-w-[330px]";

      const borderRadiusPx = dims.slotRadius > 0 ? "2px" : "0px";

      // Exact logo position matching canvas-renderer.ts so capture preview matches result PNG 1:1
      let logoHeightPct = (dims.footerHeight * 0.34) / dims.height;
      let logoLeftPct = 50;
      let logoTopPct = (dims.height - dims.footerHeight / 2) / dims.height;

      if (layout === "rows3" || layout === "hero3") {
        logoHeightPct = (dims.paddingTop * 0.46) / dims.height;
        logoLeftPct = 50;
        logoTopPct = (dims.paddingTop * 0.52) / dims.height;
      } else if (layout === "diagonal2") {
        logoHeightPct = (dims.slotHeight * 0.095) / dims.height;
        logoLeftPct = ((dims.paddingX + dims.slotWidth / 2) / dims.width) * 100;
        logoTopPct = (dims.paddingTop + dims.slotHeight + dims.gap + dims.slotHeight * 0.5) / dims.height;
      } else if (layout === "grid3x3") {
        logoHeightPct = (dims.footerHeight * 0.46) / dims.height;
        logoLeftPct = ((dims.width - dims.paddingX - dims.footerHeight * 0.23) / dims.width) * 100;
        logoTopPct = (dims.height - dims.footerHeight / 2) / dims.height;
      } else if (layout === "grid") {
        logoHeightPct = (dims.footerHeight * 0.42) / dims.height;
        logoLeftPct = 50;
        logoTopPct = (dims.height - dims.footerHeight / 2) / dims.height;
      }

      return (
        <div
          className={cn(
            "relative mx-auto w-full overflow-hidden ring-1 transition-colors duration-300 shadow-[0_20px_50px_rgba(0,0,0,0.85)]",
            containerMaxWidth,
            frameBackdropConfig
              ? "ring-white/20"
              : baseScreenTheme === "white"
                ? "bg-white ring-black/10"
                : "bg-black ring-white/15"
          )}
          style={{
            aspectRatio: `${dims.width} / ${dims.height}`,
            ...(frameBackdropConfig
              ? {
                  backgroundImage: `url(${frameBackdropConfig.imageUrl})`,
                  backgroundSize: "cover",
                  backgroundPosition: "center",
                }
              : undefined),
          }}
        >
          {/* Scrim matching canvas-renderer.ts so text/slots look identical over backdrop images */}
          {frameBackdropConfig && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0"
              style={{ backgroundColor: frameBackdropConfig.frameScrim }}
            />
          )}

          {/* Exact percentage-positioned slots derived directly from getCompositeDimensions & getSlotRects */}
          {slotRects.map((rect, idx) =>
            renderSlotContent(idx, {
              left: `${(rect.x / dims.width) * 100}%`,
              top: `${(rect.y / dims.height) * 100}%`,
              width: `${(rect.w / dims.width) * 100}%`,
              height: `${(rect.h / dims.height) * 100}%`,
              borderRadius: borderRadiusPx,
            })
          )}

          {/* Brand logo positioned identically to the final composite PNG */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 flex items-center justify-center [&>img]:h-full [&>img]:w-auto"
            style={{
              left: `${logoLeftPct}%`,
              top: `${logoTopPct * 100}%`,
              height: `${logoHeightPct * 100}%`,
            }}
          >
            {logoMark}
          </div>
        </div>
      );
    };

    return (
      <div className="relative w-full overflow-hidden rounded-none bg-transparent">
        {/* Hidden video element powering Canvas drawing */}
        <video
          ref={videoRef}
          playsInline
          muted
          autoPlay
          className="pointer-events-none absolute h-px w-px opacity-0"
        />

        <div
          className={cn(
            "relative w-full mx-auto",
            status === "error"
              ? "min-h-[280px]"
              : "py-1"
          )}
        >
          {status !== "error" && renderLiveFrame()}

          {/* Initializing overlay */}
          {status === "initializing" && (
            <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-3 rounded-2xl bg-zinc-950/90 text-white">
              <Camera className="size-7 animate-pulse text-white/70" />
            </div>
          )}

          {/* Error / No Camera fallback overlay with upload progress & thumbnails */}
          {status === "error" && (() => {
            const totalSlots = photos.length;
            const uploadedCount = photos.filter((p) => p !== null).length;
            const progressPct = totalSlots > 0 ? Math.round((uploadedCount / totalSlots) * 100) : 0;
            const thumbGridCols =
              totalSlots === 2
                ? "grid-cols-2 max-w-[260px]"
                : totalSlots === 3
                  ? "grid-cols-3 max-w-[340px]"
                  : totalSlots <= 4
                    ? "grid-cols-2 sm:grid-cols-4 max-w-[420px]"
                    : "grid-cols-3 max-w-[340px]";

            return (
              <div className="relative z-20 flex min-h-[280px] w-full flex-col items-center justify-center gap-4 bg-zinc-900 px-4 py-5 sm:px-6 sm:py-6 text-center text-white">
                <div className="flex flex-col items-center gap-2">
                  <div className="flex size-10 sm:size-11 shrink-0 items-center justify-center rounded-full bg-white/10">
                    <CameraOff className="size-5 text-rose-300" />
                  </div>
                  <div className="space-y-1 max-w-sm">
                    <p className="text-sm sm:text-base font-semibold">카메라를 열 수 없어요</p>
                    <p className="text-xs sm:text-sm leading-snug text-zinc-300">
                      {errorMessage}
                    </p>
                  </div>
                </div>

                {/* Upload progress bar + slot thumbnails */}
                {onUploadPhoto && totalSlots > 0 && (
                  <div className="w-full max-w-md space-y-3 rounded-xl border border-white/10 bg-zinc-950/70 p-3.5 sm:p-4">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-medium text-zinc-300">
                        {isUploading
                          ? "사진 불러오는 중..."
                          : uploadedCount === 0
                            ? `사진 ${totalSlots}장을 불러와 주세요`
                            : `${uploadedCount}/${totalSlots}장 업로드 완료`}
                      </span>
                      <span
                        aria-live="polite"
                        className="rounded-full bg-white/12 px-2.5 py-0.5 font-mono text-xs font-semibold tabular-nums text-white"
                      >
                        {uploadedCount}/{totalSlots}
                      </span>
                    </div>

                    <div
                      className="h-1.5 w-full overflow-hidden rounded-full bg-white/10"
                      role="progressbar"
                      aria-valuenow={uploadedCount}
                      aria-valuemin={0}
                      aria-valuemax={totalSlots}
                      aria-label="사진 업로드 진행률"
                    >
                      <div
                        className="h-full rounded-full bg-white transition-all duration-300"
                        style={{ width: `${progressPct}%` }}
                      />
                    </div>

                    <div className={cn("mx-auto grid w-full gap-2 sm:gap-2.5", thumbGridCols)}>
                      {photos.map((photo, idx) => {
                        const isNextSlot = idx === activeSlotIndex && !photo;
                        return (
                          <div
                            key={idx}
                            className={cn(
                              "group relative aspect-[3/4] overflow-hidden rounded-lg border transition-all",
                              photo
                                ? "border-white/25 bg-zinc-900"
                                : isNextSlot
                                  ? "border-dashed border-white/60 bg-white/10"
                                  : "border-dashed border-white/20 bg-white/5 hover:border-white/40"
                            )}
                          >
                            {photo ? (
                              <>
                                <button
                                  type="button"
                                  disabled={isUploading}
                                  onClick={() => openFilePicker(idx)}
                                  aria-label={`${idx + 1}번 사진 교체`}
                                  className="relative block h-full w-full text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                                >
                                  {/* eslint-disable-next-line @next/next/no-img-element */}
                                  <img
                                    src={photo.rawDataUrl}
                                    alt={`${idx + 1}번 업로드 사진`}
                                    className="h-full w-full object-cover"
                                  />
                                  <span className="pointer-events-none absolute bottom-0 inset-x-0 flex items-center justify-center gap-1 bg-black/65 py-1 text-[10px] font-medium text-white/95 backdrop-blur-[2px] transition-colors group-hover:bg-black/80">
                                    <RefreshCw className="size-2.5" />
                                    교체
                                  </span>
                                </button>
                                <span className="pointer-events-none absolute top-1 left-1 rounded bg-black/65 px-1.5 py-0.5 font-mono text-[10px] font-semibold leading-none text-white">
                                  {idx + 1}
                                </span>
                                {onRemovePhoto && (
                                  <button
                                    type="button"
                                    disabled={isUploading}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      onRemovePhoto(idx);
                                    }}
                                    aria-label={`${idx + 1}번 사진 삭제`}
                                    className="absolute top-1 right-1 flex size-5 items-center justify-center rounded-full bg-black/75 text-white ring-1 ring-white/20 transition-colors hover:bg-rose-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                                  >
                                    <X className="size-3 stroke-[2.5]" />
                                  </button>
                                )}
                              </>
                            ) : (
                              <button
                                type="button"
                                disabled={isUploading}
                                onClick={() => openFilePicker(idx)}
                                aria-label={`${idx + 1}번 사진 추가`}
                                className="flex h-full w-full flex-col items-center justify-center gap-1 text-zinc-400 transition-colors hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                              >
                                <Plus className="size-4" />
                                <span className="font-mono text-[11px] font-semibold">
                                  0{idx + 1}
                                </span>
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>

                    {uploadedCount > 0 && (
                      <p className="text-[11px] text-zinc-400">
                        사진을 누르면 교체, × 버튼으로 삭제할 수 있어요.
                      </p>
                    )}
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-center gap-2">
                  <Button
                    type="button"
                    size="default"
                    onClick={() => setRetryCount((c) => c + 1)}
                    className="h-9 sm:h-10 bg-white text-zinc-900 hover:bg-zinc-100 rounded-full px-4 sm:px-5 text-xs sm:text-sm"
                  >
                    <RefreshCw className="size-3.5 sm:size-4" />
                    다시 연결하기
                  </Button>
                  {onUploadPhoto && (
                    <>
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/*"
                        onChange={handleFileChange}
                        className="hidden"
                      />
                      <Button
                        type="button"
                        size="default"
                        variant="outline"
                        disabled={isUploading}
                        onClick={() => openFilePicker(null)}
                        className="h-9 sm:h-10 rounded-full border-white/25 bg-white/10 text-white hover:bg-white/20 hover:text-white px-4 sm:px-5 text-xs sm:text-sm"
                      >
                        <Upload className="size-3.5 sm:size-4" />
                        {uploadedCount > 0
                          ? `사진 불러오기 (${uploadedCount}/${totalSlots})`
                          : "사진 불러오기"}
                      </Button>
                    </>
                  )}
                </div>
              </div>
            );
          })()}

          {/* Clean bare countdown number ONLY (3, 2, 1) — no circles, no borders, no captions */}
          {(phase === "countdown" || phase === "retake-countdown") && countdown > 0 && (
            <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center">
              <span
                key={`${phase}-${countdown}`}
                className="countdown-pop text-8xl sm:text-9xl font-bold tabular-nums leading-none text-white drop-shadow-[0_6px_30px_rgba(0,0,0,0.65)]"
              >
                {countdown}
              </span>
            </div>
          )}

          {/* Soft translucent white flash on shutter capture */}
          {flashKey > 0 && (
            <div
              key={flashKey}
              className="flash-fade pointer-events-none absolute inset-0 z-30 bg-white"
            />
          )}
        </div>
      </div>
    );
  }
);
