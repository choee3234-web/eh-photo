"use client";

import * as React from "react";
import { Camera, CameraOff, RefreshCw, Upload } from "lucide-react";
import { cn } from "cn";

import { Button } from "@/components/ui/button";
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
  SLOT_ASPECT_RATIO,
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
  onUploadPhoto?: (dataUrl: string) => void;
  /** Optional live face stickers + beauty (baked into preview, capture and uploads). */
  effects?: FaceEffectsConfig;
}

type CameraStatus = "initializing" | "ready" | "error";

// Captured originals keep native camera / photo detail (cover-cropped to the slot aspect),
// capped to protect mobile canvas memory. Never upscaled beyond the native pixels.
const MAX_CAPTURE_WIDTH = 1920;
const MIN_CAPTURE_WIDTH = 1280;

function getCaptureSize(sourceWidth: number, sourceHeight: number): { w: number; h: number } {
  const srcAspect = sourceWidth / sourceHeight;
  const nativeW =
    srcAspect > SLOT_ASPECT_RATIO ? sourceHeight * SLOT_ASPECT_RATIO : sourceWidth;
  const w = 2 * Math.round(Math.min(MAX_CAPTURE_WIDTH, Math.max(MIN_CAPTURE_WIDTH, nativeW)) / 2);
  return { w, h: Math.round(w / SLOT_ASPECT_RATIO) };
}

const PREVIEW_WIDTH = 960;
const PREVIEW_HEIGHT = Math.round(PREVIEW_WIDTH / SLOT_ASPECT_RATIO); // 720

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
      effects,
    },
    ref
  ) {
    const videoRef = React.useRef<HTMLVideoElement | null>(null);
    const canvasRef = React.useRef<HTMLCanvasElement | null>(null);
    const streamRef = React.useRef<MediaStream | null>(null);
    const fileInputRef = React.useRef<HTMLInputElement | null>(null);
    const filterIdRef = React.useRef<FilterId>(filterId);
    const effectsRef = React.useRef<FaceEffectsConfig | undefined>(effects);

    const [status, setStatus] = React.useState<CameraStatus>("initializing");
    const [errorMessage, setErrorMessage] = React.useState<string>("");
    const [retryCount, setRetryCount] = React.useState<number>(0);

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
          video.videoHeight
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

    const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file || !onUploadPhoto) return;

      const reader = new FileReader();
      reader.onload = () => {
        const img = new Image();
        img.onload = () => {
          const { w: CAPTURE_WIDTH, h: CAPTURE_HEIGHT } = getCaptureSize(
            img.naturalWidth || img.width,
            img.naturalHeight || img.height
          );
          const offscreen = document.createElement("canvas");
          offscreen.width = CAPTURE_WIDTH;
          offscreen.height = CAPTURE_HEIGHT;
          const ctx = offscreen.getContext("2d");
          if (!ctx) return;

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
          const finish = () => onUploadPhoto(offscreen.toDataURL("image/jpeg", 0.96));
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
        }
      };
      reader.readAsDataURL(file);
      e.target.value = "";
    };

    const isLightFrame = frameBackdropConfig
      ? frameBackdropConfig.isLight
      : baseScreenTheme === "white";

    const renderSlotContent = (idx: number, slotClassName: string) => {
      const isActive = idx === activeSlotIndex;
      const captured = photos[idx];

      return (
        <div
          key={idx}
          className={cn(
            "relative overflow-hidden rounded-none",
            isLightFrame ? "bg-zinc-200/80" : "bg-zinc-900",
            isActive && "ring-2 ring-white/85",
            slotClassName
          )}
        >
          {isActive ? (
            <canvas
              ref={canvasRef}
              width={PREVIEW_WIDTH}
              height={PREVIEW_HEIGHT}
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
            <div
              className={cn(
                "flex h-full w-full items-center justify-center font-mono text-xs sm:text-sm font-semibold",
                isLightFrame ? "text-zinc-500" : "text-zinc-500"
              )}
            >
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
          : layout === "grid3x3"
            ? "max-w-[290px] sm:max-w-[340px]"
            : "max-w-[270px] sm:max-w-[320px]";

      return (
        <div
          className={cn(
            "relative mx-auto w-full px-1 py-1",
            containerMaxWidth
          )}
        >
          <div className="relative z-10 flex flex-col gap-2">
            {(layout === "rows3" || layout === "hero3") && (
              <div className="flex h-5 sm:h-6 items-center justify-center [&>img]:size-3 [&>img]:sm:size-3.5">
                {logoMark}
              </div>
            )}

            {layout === "strip" && (
              <div className="flex flex-col gap-1.5 sm:gap-2">
                {[0, 1, 2, 3].map((idx) => renderSlotContent(idx, "aspect-[4/3] w-full"))}
              </div>
            )}

            {layout === "grid" && (
              <div className="grid grid-cols-2 gap-1.5 sm:gap-2">
                {[0, 1, 2, 3].map((idx) => renderSlotContent(idx, "aspect-[4/3] w-full"))}
              </div>
            )}

            {layout === "rows3" && (
              <div className="flex flex-col gap-1.5 sm:gap-2">
                {[0, 1, 2].map((idx) => renderSlotContent(idx, "aspect-[20/9] w-full"))}
              </div>
            )}

            {layout === "diagonal2" && (
              <div className="grid grid-cols-2 grid-rows-2 gap-2 sm:gap-2.5">
                {renderSlotContent(0, "aspect-[3/4] w-full")}
                <div />
                <div className="flex items-center justify-center [&>img]:size-4 [&>img]:sm:size-5">
                  {logoMark}
                </div>
                {renderSlotContent(1, "aspect-[3/4] w-full")}
              </div>
            )}

            {layout === "grid3x3" && (
              <div className="grid grid-cols-3 gap-1 sm:gap-1.5">
                {Array.from({ length: 9 }).map((_, idx) =>
                  renderSlotContent(idx, "aspect-[4/3] w-full")
                )}
              </div>
            )}

            {layout === "hero3" && (
              <div className="flex flex-col gap-1.5 sm:gap-2">
                {renderSlotContent(0, "aspect-[10/9] w-full")}
                <div className="grid grid-cols-3 gap-1.5">
                  {[1, 2, 3].map((idx) => renderSlotContent(idx, "aspect-[1/1.05] w-full"))}
                </div>
              </div>
            )}

            {(layout === "strip" || layout === "grid") && (
              <div className="flex h-6 sm:h-7 items-center justify-center [&>img]:size-3 [&>img]:sm:size-3.5">
                {logoMark}
              </div>
            )}

            {layout === "grid3x3" && (
              <div className="flex h-5 sm:h-6 items-center justify-end pr-1 [&>img]:size-3 [&>img]:sm:size-3.5">
                {logoMark}
              </div>
            )}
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
              ? "min-h-[240px] sm:aspect-[4/3] sm:max-h-[62dvh]"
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

          {/* Error / No Camera fallback overlay */}
          {status === "error" && (
            <div className="relative z-20 flex min-h-[240px] sm:h-full w-full flex-col items-center justify-center gap-3 sm:gap-4 bg-zinc-900 px-4 py-5 sm:px-6 sm:py-6 text-center text-white">
              <div className="flex size-11 sm:size-13 shrink-0 items-center justify-center rounded-full bg-white/10">
                <CameraOff className="size-5 sm:size-6 text-rose-300" />
              </div>
              <div className="space-y-1 max-w-sm">
                <p className="text-sm sm:text-base font-semibold">카메라를 열 수 없어요</p>
                <p className="text-xs sm:text-sm leading-snug sm:leading-relaxed text-zinc-300">
                  {errorMessage}
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2 pt-0.5">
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
                      onClick={() => fileInputRef.current?.click()}
                      className="h-9 sm:h-10 rounded-full border-white/25 bg-white/10 text-white hover:bg-white/20 hover:text-white px-4 sm:px-5 text-xs sm:text-sm"
                    >
                      <Upload className="size-3.5 sm:size-4" />
                      사진 불러오기
                    </Button>
                  </>
                )}
              </div>
            </div>
          )}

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
