"use client";

import * as React from "react";
import { RotateCcw, ZoomIn, ZoomOut } from "lucide-react";

import { drawFilteredMedia } from "@/lib/filters";
import {
  clampFraming,
  type CapturedPhoto,
  DEFAULT_FRAMING,
  type FilterId,
  isDefaultFraming,
  MAX_FRAMING_SCALE,
  MIN_FRAMING_SCALE,
  type PhotoAdjustments,
  type PhotoFraming,
} from "@/lib/photobooth";

interface CutFramingEditorProps {
  index: number;
  photo: CapturedPhoto;
  /** Width / height of the cut slot in the final composite */
  slotAspect: number;
  filterId: FilterId;
  monochrome: boolean;
  monochromeIntensity: number;
  adjustments?: PhotoAdjustments;
  onChange: (framing: PhotoFraming | null) => void;
}

const EDITOR_RENDER_WIDTH = 720;

export function CutFramingEditor({
  index,
  photo,
  slotAspect,
  filterId,
  monochrome,
  monochromeIntensity,
  adjustments,
  onChange,
}: CutFramingEditorProps) {
  const canvasRef = React.useRef<HTMLCanvasElement | null>(null);
  const [img, setImg] = React.useState<HTMLImageElement | null>(null);

  React.useEffect(() => {
    let active = true;
    const el = new Image();
    el.onload = () => {
      if (active) setImg(el);
    };
    el.src = photo.rawDataUrl;
    return () => {
      active = false;
    };
  }, [photo.rawDataUrl]);

  const srcAspect = img ? (img.naturalWidth || img.width) / (img.naturalHeight || img.height) : 0;
  const framing = React.useMemo(
    () => clampFraming(photo.framing ?? DEFAULT_FRAMING, srcAspect, slotAspect),
    [photo.framing, srcAspect, slotAspect]
  );

  const framingRef = React.useRef(framing);

  const onChangeRef = React.useRef(onChange);

  const srcAspectRef = React.useRef(srcAspect);
  React.useEffect(() => {
    framingRef.current = framing;
    onChangeRef.current = onChange;
    srcAspectRef.current = srcAspect;
  });

  const emit = React.useCallback(
    (next: PhotoFraming) => {
      const clamped = clampFraming(next, srcAspectRef.current, slotAspect);
      onChangeRef.current(isDefaultFraming(clamped) ? null : clamped);
    },
    [slotAspect]
  );

  // Draw using exactly the same crop math as the final PNG renderer
  React.useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !img) return;
    canvas.width = EDITOR_RENDER_WIDTH;
    canvas.height = Math.round(EDITOR_RENDER_WIDTH / slotAspect);
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    drawFilteredMedia(ctx, img, {
      dx: 0,
      dy: 0,
      dw: canvas.width,
      dh: canvas.height,
      filterId,
      monochrome,
      monochromeIntensity,
      adjustments,
      mirrored: false,
      sourceWidth: img.naturalWidth || img.width,
      sourceHeight: img.naturalHeight || img.height,
      framing,
    });
  }, [img, slotAspect, filterId, monochrome, monochromeIntensity, adjustments, framing]);

  // Pointer drag (mouse / touch / pen) + two-finger pinch
  const pointersRef = React.useRef(new Map<number, { x: number; y: number }>());
  const gestureRef = React.useRef<{
    framing: PhotoFraming;
    x: number;
    y: number;
    dist: number;
  } | null>(null);

  const snapshotGesture = () => {
    const pts = Array.from(pointersRef.current.values());
    if (pts.length === 0) {
      gestureRef.current = null;
      return;
    }
    const cx = pts.reduce((s, p) => s + p.x, 0) / pts.length;
    const cy = pts.reduce((s, p) => s + p.y, 0) / pts.length;
    const dist = pts.length >= 2 ? Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y) : 0;
    gestureRef.current = { framing: framingRef.current, x: cx, y: cy, dist };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    snapshotGesture();
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!pointersRef.current.has(e.pointerId)) return;
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const g = gestureRef.current;
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!g || !rect || rect.width <= 0 || rect.height <= 0) return;

    const pts = Array.from(pointersRef.current.values());
    const cx = pts.reduce((s, p) => s + p.x, 0) / pts.length;
    const cy = pts.reduce((s, p) => s + p.y, 0) / pts.length;
    let scale = g.framing.scale;
    if (pts.length >= 2 && g.dist > 0) {
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      scale = g.framing.scale * (dist / g.dist);
    }
    emit({
      scale,
      offsetX: g.framing.offsetX + (cx - g.x) / rect.width,
      offsetY: g.framing.offsetY + (cy - g.y) / rect.height,
    });
  };

  const handlePointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    pointersRef.current.delete(e.pointerId);
    snapshotGesture();
  };

  // Wheel zoom (needs a non-passive listener to prevent page scroll)
  const surfaceRef = React.useRef<HTMLDivElement | null>(null);
  React.useEffect(() => {
    const el = surfaceRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const cur = framingRef.current;
      emit({ ...cur, scale: cur.scale * Math.exp(-e.deltaY * 0.0015) });
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [emit]);

  const setScale = (scale: number) => emit({ ...framingRef.current, scale });
  const canReset = !isDefaultFraming(photo.framing);

  return (
    <div className="mx-auto flex w-full max-w-[440px] flex-col gap-2.5 rounded-xl border border-white/15 bg-zinc-900/80 p-3">
      <div className="flex items-center justify-between text-xs font-medium text-zinc-300">
        <span>{index + 1}번 컷 프레이밍 · 드래그로 이동, 휠/핀치로 확대</span>
        <button
          type="button"
          onClick={() => onChange(null)}
          disabled={!canReset}
          aria-label={`${index + 1}번 컷 프레이밍 초기화`}
          className="flex items-center gap-1 rounded-full border border-white/20 px-2.5 py-1 text-[11px] hover:bg-white/10 disabled:opacity-35"
        >
          <RotateCcw className="size-3" />
          초기화
        </button>
      </div>

      <div
        ref={surfaceRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerEnd}
        onPointerCancel={handlePointerEnd}
        className="mx-auto w-full cursor-move overflow-hidden rounded-lg bg-zinc-800 ring-1 ring-white/20 select-none"
        style={{
          touchAction: "none",
          aspectRatio: `${slotAspect}`,
          maxHeight: 360,
          maxWidth: `${360 * slotAspect}px`,
        }}
      >
        <canvas
          ref={canvasRef}
          className="pointer-events-none block h-full w-full"
          aria-label={`${index + 1}번 컷 프레이밍 편집 화면`}
        />
      </div>

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => setScale(framing.scale - 0.1)}
          disabled={framing.scale <= MIN_FRAMING_SCALE}
          aria-label="컷 사진 축소"
          className="flex size-6 shrink-0 items-center justify-center rounded-full hover:bg-white/10 disabled:opacity-35"
        >
          <ZoomOut className="size-3.5" />
        </button>
        <input
          type="range"
          min={MIN_FRAMING_SCALE}
          max={MAX_FRAMING_SCALE}
          step={0.01}
          value={framing.scale}
          onChange={(e) => setScale(Number(e.target.value))}
          aria-label="컷 사진 배율"
          className="h-1.5 w-full cursor-pointer accent-white"
        />
        <button
          type="button"
          onClick={() => setScale(framing.scale + 0.1)}
          disabled={framing.scale >= MAX_FRAMING_SCALE}
          aria-label="컷 사진 확대"
          className="flex size-6 shrink-0 items-center justify-center rounded-full hover:bg-white/10 disabled:opacity-35"
        >
          <ZoomIn className="size-3.5" />
        </button>
        <span className="min-w-9 text-right font-mono text-[11px] tabular-nums text-zinc-200">
          {framing.scale.toFixed(2)}x
        </span>
      </div>
    </div>
  );
}
