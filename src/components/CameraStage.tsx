"use client";

import * as React from "react";
import {
  Camera,
  CameraOff,
  FlipHorizontal2,
  RefreshCw,
  SwitchCamera,
  Upload,
  Volume2,
  VolumeX,
} from "lucide-react";
import { cn } from "cn";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { drawFilteredMedia } from "@/lib/filters";
import {
  type BoothPhase,
  type FilterId,
  getFilterConfig,
  REST_SECONDS,
  SLOT_ASPECT_RATIO,
} from "@/lib/photobooth";

export interface CameraStageHandle {
  /** Captures a high-resolution raw (unfiltered) frame matching the preview mirroring & crop. */
  captureRawFrame: () => string | null;
}

interface CameraStageProps {
  filterId: FilterId;
  phase: BoothPhase;
  totalCuts: number;
  currentCutIndex: number;
  countdown: number;
  restRemaining: number;
  flashKey: number;
  soundEnabled: boolean;
  onToggleSound: () => void;
  onReadyChange: (ready: boolean) => void;
  onUploadPhoto?: (dataUrl: string) => void;
  retakeTargetIndex: number | null;
  disabled?: boolean;
}

type CameraStatus = "initializing" | "ready" | "error";

const CAPTURE_WIDTH = 1280;
const CAPTURE_HEIGHT = Math.round(CAPTURE_WIDTH / SLOT_ASPECT_RATIO); // 960

const PREVIEW_WIDTH = 960;
const PREVIEW_HEIGHT = Math.round(PREVIEW_WIDTH / SLOT_ASPECT_RATIO); // 720

export const CameraStage = React.forwardRef<CameraStageHandle, CameraStageProps>(
  function CameraStage(
    {
      filterId,
      phase,
      totalCuts,
      currentCutIndex,
      countdown,
      restRemaining,
      flashKey,
      soundEnabled,
      onToggleSound,
      onReadyChange,
      onUploadPhoto,
      retakeTargetIndex,
    },
    ref
  ) {
    const videoRef = React.useRef<HTMLVideoElement | null>(null);
    const canvasRef = React.useRef<HTMLCanvasElement | null>(null);
    const streamRef = React.useRef<MediaStream | null>(null);
    const fileInputRef = React.useRef<HTMLInputElement | null>(null);
    const filterIdRef = React.useRef<FilterId>(filterId);
    const mirroredRef = React.useRef<boolean>(true);

    const [status, setStatus] = React.useState<CameraStatus>("initializing");
    const [errorMessage, setErrorMessage] = React.useState<string>("");
    const [facingMode, setFacingMode] = React.useState<"user" | "environment">("user");
    const [mirrored, setMirrored] = React.useState<boolean>(true);
    const [hasMultipleCameras, setHasMultipleCameras] = React.useState<boolean>(false);
    const [retryCount, setRetryCount] = React.useState<number>(0);

    React.useEffect(() => {
      filterIdRef.current = filterId;
    }, [filterId]);

    React.useEffect(() => {
      mirroredRef.current = mirrored;
    }, [mirrored]);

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

        const offscreen = document.createElement("canvas");
        offscreen.width = CAPTURE_WIDTH;
        offscreen.height = CAPTURE_HEIGHT;
        const ctx = offscreen.getContext("2d");
        if (!ctx) return null;

        // Capture raw unfiltered frame with identical mirroring and 4:3 object-cover crop
        drawFilteredMedia(ctx, video, {
          dx: 0,
          dy: 0,
          dw: CAPTURE_WIDTH,
          dh: CAPTURE_HEIGHT,
          filterId: "original",
          mirrored: mirroredRef.current,
          sourceWidth: video.videoWidth,
          sourceHeight: video.videoHeight,
        });

        return offscreen.toDataURL("image/jpeg", 0.94);
      },
    }));

    // Initialize / restart camera stream when facingMode or retryCount changes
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
              "이 브라우저에서는 카메라를 사용할 수 없습니다. HTTPS 환경이거나 최신 브라우저에서 접속해 주세요."
            );
          }
          return;
        }

        const constraintAttempts: MediaStreamConstraints[] = [
          {
            video: {
              facingMode: { ideal: facingMode },
              width: { ideal: 1280 },
              height: { ideal: 960 },
            },
            audio: false,
          },
          {
            video: { facingMode },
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
            // Don't retry if user explicitly denied permission
            if (
              err instanceof DOMException &&
              (err.name === "NotAllowedError" || err.name === "PermissionDeniedError")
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
                "카메라 권한이 거부되었습니다. 브라우저 주소창의 권한 설정에서 카메라를 허용한 뒤 다시 시도해 주세요."
              );
            } else if (
              lastError.name === "NotFoundError" ||
              lastError.name === "DevicesNotFoundError"
            ) {
              setErrorMessage(
                "연결된 카메라를 찾을 수 없습니다. 웹캠 연결을 확인하거나 아래 버튼으로 사진 파일을 불러올 수 있어요."
              );
            } else if (
              lastError.name === "NotReadableError" ||
              lastError.name === "TrackStartError"
            ) {
              setErrorMessage(
                "다른 앱이 카메라를 사용 중입니다. 사용 중인 앱을 닫고 다시 시도해 주세요."
              );
            } else {
              setErrorMessage("카메라를 시작할 수 없습니다. 권한과 연결 상태를 확인해 주세요.");
            }
          } else {
            setErrorMessage("카메라를 시작할 수 없습니다. 권한과 연결 상태를 확인해 주세요.");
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
            // Some browsers trigger play after loadedmetadata
          }
        }

        // Check if multiple cameras exist to enable switching
        try {
          const devices = await navigator.mediaDevices.enumerateDevices();
          const videoInputs = devices.filter((d) => d.kind === "videoinput");
          if (!cancelled) {
            setHasMultipleCameras(videoInputs.length > 1);
          }
        } catch {
          // Ignore device enumeration errors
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
    }, [facingMode, retryCount]);

    // Real-time filtered preview loop on HTML5 Canvas
    React.useEffect(() => {
      let rafId = 0;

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
          if (ctx) {
            drawFilteredMedia(ctx, video, {
              dx: 0,
              dy: 0,
              dw: canvas.width,
              dh: canvas.height,
              filterId: filterIdRef.current,
              mirrored: mirroredRef.current,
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

    const handleSwitchCamera = () => {
      const next = facingMode === "user" ? "environment" : "user";
      setFacingMode(next);
      // Mirror front camera by default like a mirror, un-mirror rear camera
      setMirrored(next === "user");
    };

    const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file || !onUploadPhoto) return;

      const reader = new FileReader();
      reader.onload = () => {
        const img = new Image();
        img.onload = () => {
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
          onUploadPhoto(offscreen.toDataURL("image/jpeg", 0.94));
        };
        if (typeof reader.result === "string") {
          img.src = reader.result;
        }
      };
      reader.readAsDataURL(file);
      e.target.value = "";
    };

    const activeFilter = getFilterConfig(filterId);
    const isBusy = phase !== "idle";

    return (
      <div className="relative w-full overflow-hidden rounded-2xl bg-zinc-950 shadow-lg ring-1 ring-black/10">
        {/* Hidden video element powering Canvas drawing */}
        <video
          ref={videoRef}
          playsInline
          muted
          autoPlay
          className="pointer-events-none absolute h-px w-px opacity-0"
        />

        {/* Responsive 4:3 viewfinder matching exact final frame slot aspect ratio */}
        <div className="relative aspect-[4/3] w-full max-h-[60dvh] overflow-hidden bg-zinc-950 mx-auto">
          <canvas
            ref={canvasRef}
            width={PREVIEW_WIDTH}
            height={PREVIEW_HEIGHT}
            className={cn(
              "h-full w-full object-cover transition-opacity duration-300",
              status === "ready" ? "opacity-100" : "opacity-0"
            )}
          />

          {/* Subtle framing guide corners (clear of top overlay badges/buttons) */}
          {status === "ready" && (
            <div className="pointer-events-none absolute inset-x-4 top-13 bottom-8 sm:inset-x-6 sm:top-14 sm:bottom-10">
              <div className="absolute top-0 left-0 h-5 w-5 border-t-2 border-l-2 border-white/40 rounded-tl-md" />
              <div className="absolute top-0 right-0 h-5 w-5 border-t-2 border-r-2 border-white/40 rounded-tr-md" />
              <div className="absolute bottom-0 left-0 h-5 w-5 border-b-2 border-l-2 border-white/40 rounded-bl-md" />
              <div className="absolute bottom-0 right-0 h-5 w-5 border-b-2 border-r-2 border-white/40 rounded-br-md" />
            </div>
          )}

          {/* Top overlay bar inside viewfinder */}
          <div className="absolute inset-x-0 top-0 z-10 flex items-center justify-between gap-2 bg-gradient-to-b from-black/55 via-black/20 to-transparent p-3 sm:p-4">
            <div className="flex items-center gap-2 min-w-0">
              {status === "ready" ? (
                <Badge className="bg-black/50 text-white border-white/15 backdrop-blur-sm gap-1.5 px-2.5 h-6">
                  <span
                    className={cn(
                      "inline-block size-2 rounded-full",
                      isBusy ? "bg-rose-400 animate-pulse" : "bg-emerald-400"
                    )}
                  />
                  {phase === "retake-countdown" && retakeTargetIndex !== null
                    ? `${retakeTargetIndex + 1}번 컷 다시 촬영`
                    : isBusy
                      ? `${currentCutIndex + 1} / ${totalCuts} 촬영 중`
                      : "LIVE"}
                </Badge>
              ) : (
                <Badge className="bg-black/50 text-white/80 border-white/15 backdrop-blur-sm h-6">
                  카메라 준비
                </Badge>
              )}

              {status === "ready" && (
                <Badge
                  variant="secondary"
                  className="hidden sm:inline-flex bg-black/40 text-white/90 border-white/10 backdrop-blur-sm h-6"
                >
                  {activeFilter.label}
                </Badge>
              )}
            </div>

            <div className="flex items-center gap-1.5">
              <Button
                type="button"
                size="icon-sm"
                variant="ghost"
                onClick={onToggleSound}
                aria-label={soundEnabled ? "효과음 끄기" : "효과음 켜기"}
                title={soundEnabled ? "효과음 끄기" : "효과음 켜기"}
                className="rounded-full bg-black/45 text-white hover:bg-black/65 hover:text-white backdrop-blur-sm"
              >
                {soundEnabled ? <Volume2 className="size-4" /> : <VolumeX className="size-4" />}
              </Button>

              <Button
                type="button"
                size="icon-sm"
                variant="ghost"
                onClick={() => setMirrored((prev) => !prev)}
                disabled={status !== "ready" || isBusy}
                aria-label={mirrored ? "좌우 반전 해제" : "좌우 반전 적용"}
                title={mirrored ? "좌우 반전 켜짐 (거울 모드)" : "좌우 반전 꺼짐"}
                className={cn(
                  "rounded-full backdrop-blur-sm hover:text-white",
                  mirrored
                    ? "bg-white/25 text-white hover:bg-white/35"
                    : "bg-black/45 text-white/80 hover:bg-black/65"
                )}
              >
                <FlipHorizontal2 className="size-4" />
              </Button>

              {hasMultipleCameras && (
                <Button
                  type="button"
                  size="icon-sm"
                  variant="ghost"
                  onClick={handleSwitchCamera}
                  disabled={isBusy}
                  aria-label="카메라 전환"
                  title="전면/후면 카메라 전환"
                  className="rounded-full bg-black/45 text-white hover:bg-black/65 hover:text-white backdrop-blur-sm"
                >
                  <SwitchCamera className="size-4" />
                </Button>
              )}
            </div>
          </div>

          {/* Bottom live indicator dots during sequence */}
          {status === "ready" && (
            <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 flex items-center justify-center bg-gradient-to-t from-black/45 to-transparent px-4 pb-3 pt-6">
              {phase === "retake-countdown" && retakeTargetIndex !== null ? (
                <span className="rounded-full bg-black/55 px-3 py-1 text-xs font-medium text-white backdrop-blur-sm">
                  {retakeTargetIndex + 1}번째 컷을 다시 촬영합니다
                </span>
              ) : (
                <div className="flex items-center gap-1.5 sm:gap-2">
                  {Array.from({ length: totalCuts }).map((_, idx) => {
                    const isCurrent = isBusy && idx === currentCutIndex;
                    const isDone = isBusy && idx < currentCutIndex;
                    return (
                      <span
                        key={idx}
                        className={cn(
                          "h-1.5 rounded-full transition-all duration-300",
                          isCurrent
                            ? totalCuts > 4
                              ? "w-5 bg-white"
                              : "w-7 bg-white"
                            : isDone
                              ? totalCuts > 4
                                ? "w-2 bg-emerald-400"
                                : "w-2.5 bg-emerald-400"
                              : totalCuts > 4
                                ? "w-2 bg-white/40"
                                : "w-2.5 bg-white/40"
                        )}
                      />
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Initializing overlay */}
          {status === "initializing" && (
            <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-3 bg-zinc-900 text-white">
              <div className="flex size-12 items-center justify-center rounded-full bg-white/10">
                <Camera className="size-6 animate-pulse text-white/90" />
              </div>
              <p className="text-sm font-medium text-white/85">카메라를 연결하는 중...</p>
            </div>
          )}

          {/* Error / No Camera fallback overlay */}
          {status === "error" && (
            <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-4 bg-zinc-900 px-6 text-center text-white">
              <div className="flex size-14 items-center justify-center rounded-full bg-white/10">
                <CameraOff className="size-7 text-rose-300" />
              </div>
              <div className="space-y-1.5 max-w-sm">
                <p className="text-sm sm:text-base font-semibold">카메라를 열 수 없어요</p>
                <p className="text-xs sm:text-sm leading-relaxed text-zinc-300">{errorMessage}</p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2">
                <Button
                  type="button"
                  size="lg"
                  onClick={() => setRetryCount((c) => c + 1)}
                  className="bg-white text-zinc-900 hover:bg-zinc-100 rounded-full px-5"
                >
                  <RefreshCw className="size-4" />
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
                      size="lg"
                      variant="outline"
                      onClick={() => fileInputRef.current?.click()}
                      className="rounded-full border-white/25 bg-white/10 text-white hover:bg-white/20 hover:text-white px-5"
                    >
                      <Upload className="size-4" />
                      사진 불러오기
                    </Button>
                  </>
                )}
              </div>
            </div>
          )}

          {/* Big Center Countdown Overlay */}
          {(phase === "countdown" || phase === "retake-countdown") && countdown > 0 && (
            <div className="pointer-events-none absolute inset-0 z-20 flex flex-col items-center justify-center bg-black/20">
              <div
                key={`${phase}-${currentCutIndex}-${countdown}`}
                className="countdown-pop flex size-28 sm:size-36 items-center justify-center rounded-full bg-black/45 text-white ring-4 ring-white/80 backdrop-blur-xs shadow-2xl"
              >
                <span className="text-6xl sm:text-7xl font-extrabold tabular-nums leading-none drop-shadow-md">
                  {countdown}
                </span>
              </div>
              <span className="mt-4 rounded-full bg-black/55 px-3.5 py-1 text-xs sm:text-sm font-medium text-white backdrop-blur-sm">
                {phase === "retake-countdown" && retakeTargetIndex !== null
                  ? `${retakeTargetIndex + 1}번 컷 포즈를 잡아주세요!`
                  : `${currentCutIndex + 1}번째 컷 촬영 준비`}
              </span>
            </div>
          )}

          {/* 2-second Rest Overlay between shots */}
          {phase === "rest" && (
            <div className="pointer-events-none absolute inset-0 z-20 flex flex-col items-center justify-center bg-black/35 px-4 text-center backdrop-blur-[2px]">
              <div className="flex flex-col items-center gap-3 rounded-2xl bg-black/60 px-6 py-5 text-white ring-1 ring-white/20 backdrop-blur-sm">
                <Badge className="bg-emerald-400 text-zinc-950 font-semibold">
                  {currentCutIndex} / {totalCuts} 촬영 완료
                </Badge>
                <p className="text-xl sm:text-2xl font-bold tracking-tight">포즈를 바꿔보세요!</p>
                <p className="text-xs sm:text-sm text-white/80">
                  {restRemaining > 0
                    ? `${restRemaining}초 뒤 ${currentCutIndex + 1}번째 컷이 시작됩니다`
                    : `곧 ${currentCutIndex + 1}번째 컷을 촬영합니다`}
                </p>
                <div className="mt-1 h-1.5 w-44 overflow-hidden rounded-full bg-white/20">
                  <div
                    key={`rest-${currentCutIndex}`}
                    className="rest-progress h-full rounded-full bg-white"
                    style={{ animationDuration: `${REST_SECONDS}s` }}
                  />
                </div>
              </div>
            </div>
          )}

          {/* White Flash Overlay triggered on every shutter click */}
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
