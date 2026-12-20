/**
 * Real-time face stickers + beauty warp.
 *
 * Everything here draws onto an already-mirrored canvas (preview, capture and upload all go
 * through the same functions), so stickers are never flipped again and the saved JPEG/PNG
 * matches what the user saw in the preview.
 *
 * Face landmarks come from MediaPipe FaceLandmarker (lazy-loaded, self-hosted in /public).
 * Every public function is failure-safe: if the model is loading, slow, or unsupported the
 * callers simply get "no faces" and the normal camera / upload flow keeps working.
 */
import type { FaceLandmarker } from "@mediapipe/tasks-vision";

export type StickerId = "none" | "bird" | "heart";

export interface StickerOption {
  id: StickerId;
  label: string;
}

export const STICKER_OPTIONS: StickerOption[] = [
  { id: "none", label: "없음" },
  { id: "bird", label: "새" },
  { id: "heart", label: "하트" },
];

export interface BeautySettings {
  enabled: boolean;
  /** 0..100 */
  eye: number;
  /** 0..100 — nose shrink */
  nose: number;
}

export interface FaceEffectsConfig {
  stickerId: StickerId;
  beauty: BeautySettings;
}

export const DEFAULT_BEAUTY: BeautySettings = { enabled: false, eye: 40, nose: 30 };
export const DEFAULT_FACE_EFFECTS: FaceEffectsConfig = {
  stickerId: "none",
  beauty: DEFAULT_BEAUTY,
};

export function hasActiveEffects(cfg: FaceEffectsConfig): boolean {
  const b = cfg.beauty;
  return cfg.stickerId !== "none" || (b.enabled && (b.eye > 0 || b.nose > 0));
}

export interface Pt {
  x: number;
  y: number;
}
export type FaceLandmarks = Pt[];

/* ------------------------------------------------------------------ */
/* Landmarker lifecycle (lazy, cached, failure-safe)                   */
/* ------------------------------------------------------------------ */

export type EffectsStatus = "idle" | "loading" | "ready" | "unavailable";

const LOAD_TIMEOUT_MS = 25000;
let landmarker: FaceLandmarker | null = null;
let status: EffectsStatus = "idle";
let loadStarted = false;
const listeners = new Set<() => void>();

function setStatus(next: EffectsStatus) {
  if (status === next) return;
  status = next;
  listeners.forEach((fn) => fn());
}

export function getEffectsStatus(): EffectsStatus {
  return status;
}

export function subscribeEffectsStatus(fn: () => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

async function loadLandmarker(): Promise<void> {
  try {
    const vision = await import("@mediapipe/tasks-vision");
    const fileset = await vision.FilesetResolver.forVisionTasks("/mediapipe/wasm");
    const create = (delegate: "GPU" | "CPU") =>
      vision.FaceLandmarker.createFromOptions(fileset, {
        baseOptions: { modelAssetPath: "/models/face_landmarker.task", delegate },
        runningMode: "VIDEO",
        numFaces: 4,
        minFaceDetectionConfidence: 0.4,
        minFacePresenceConfidence: 0.4,
        minTrackingConfidence: 0.4,
      });
    let lm: FaceLandmarker;
    try {
      lm = await create("GPU");
    } catch {
      lm = await create("CPU");
    }
    landmarker = lm;
    setStatus("ready");
  } catch {
    setStatus("unavailable");
  }
}

/** Starts loading the model once (no-op afterwards). Never throws, never blocks. */
export function startLoadingLandmarker(): void {
  if (loadStarted || typeof window === "undefined") return;
  loadStarted = true;
  setStatus("loading");
  void loadLandmarker();
  window.setTimeout(() => {
    if (status === "loading") setStatus("unavailable");
  }, LOAD_TIMEOUT_MS);
}

/** Retry after a failure (e.g. user taps retry). */
export function retryLoadingLandmarker(): void {
  if (status !== "unavailable" || landmarker) return;
  loadStarted = false;
  startLoadingLandmarker();
}

/** Resolves true when ready, false if unavailable or not ready within the timeout. */
export function waitForLandmarker(timeoutMs: number): Promise<boolean> {
  if (status === "ready") return Promise.resolve(true);
  if (status === "unavailable") return Promise.resolve(false);
  return new Promise((resolve) => {
    const done = (ok: boolean) => {
      window.clearTimeout(timer);
      unsub();
      resolve(ok);
    };
    const timer = window.setTimeout(() => done(status === "ready"), timeoutMs);
    const unsub = subscribeEffectsStatus(() => {
      if (status === "ready") done(true);
      else if (status === "unavailable") done(false);
    });
  });
}

/* ------------------------------------------------------------------ */
/* Detection + tracking                                                */
/* ------------------------------------------------------------------ */

const DETECT_WIDTH = 384;
let detectCanvas: HTMLCanvasElement | null = null;
let lastTimestamp = 0;
let lastRun = 0;
let interval = 66;
let slowCount = 0;
let errorCount = 0;
let trackedFaces: FaceLandmarks[] = [];
let trackedAt = 0;

function runDetect(source: HTMLCanvasElement): FaceLandmarks[] | null {
  if (!landmarker || status !== "ready") return null;
  if (!detectCanvas) detectCanvas = document.createElement("canvas");
  const scale = DETECT_WIDTH / source.width;
  detectCanvas.width = DETECT_WIDTH;
  detectCanvas.height = Math.max(1, Math.round(source.height * scale));
  const dctx = detectCanvas.getContext("2d");
  if (!dctx) return null;
  dctx.drawImage(source, 0, 0, detectCanvas.width, detectCanvas.height);
  const ts = Math.max(lastTimestamp + 1, performance.now());
  lastTimestamp = ts;
  const result = landmarker.detectForVideo(detectCanvas, ts);
  return result.faceLandmarks.map((face) => face.map((p) => ({ x: p.x, y: p.y })));
}

function smooth(prev: FaceLandmarks[], next: FaceLandmarks[]): FaceLandmarks[] {
  return next.map((face, i) => {
    const old = prev[i];
    if (!old || old.length !== face.length) return face;
    return face.map((p, k) => ({
      x: old[k].x + (p.x - old[k].x) * 0.6,
      y: old[k].y + (p.y - old[k].y) * 0.6,
    }));
  });
}

/**
 * Throttled, adaptive tracking call for the live preview loop. Cheap when not due.
 * If detection is persistently slow or errors repeatedly, effects are switched off
 * automatically so the camera preview never stutters.
 */
export function trackFaces(source: HTMLCanvasElement): void {
  if (status !== "ready") return;
  const now = performance.now();
  if (now - lastRun < interval) return;
  lastRun = now;
  const t0 = performance.now();
  try {
    const faces = runDetect(source);
    if (faces) {
      trackedFaces = smooth(trackedFaces, faces);
      trackedAt = now;
    }
    errorCount = 0;
  } catch {
    errorCount += 1;
    if (errorCount >= 5) setStatus("unavailable");
  }
  const dur = performance.now() - t0;
  interval = Math.min(500, Math.max(66, dur * 1.6));
  if (dur > 450) {
    slowCount += 1;
    if (slowCount >= 4) setStatus("unavailable");
  } else {
    slowCount = 0;
  }
}

/** Last tracked faces from the preview loop (empty if stale). */
export function getTrackedFaces(maxAgeMs: number): FaceLandmarks[] {
  return performance.now() - trackedAt <= maxAgeMs ? trackedFaces : [];
}

/** One-shot detection for capture / uploaded stills. Returns [] on any problem. */
export function detectFacesOnce(source: HTMLCanvasElement): FaceLandmarks[] {
  try {
    return runDetect(source) ?? [];
  } catch {
    return [];
  }
}

/* ------------------------------------------------------------------ */
/* Beauty warp                                                         */
/* ------------------------------------------------------------------ */

type WarpKind = "bulge" | "pinch" | "inward";

interface WarpOp {
  cx: number;
  cy: number;
  r: number;
  kind: WarpKind;
  strength: number;
  dir: number;
}

function sample(src: ImageData, x: number, y: number, out: Uint8ClampedArray, o: number) {
  const w = src.width;
  const h = src.height;
  const fx = Math.min(w - 1.001, Math.max(0, x));
  const fy = Math.min(h - 1.001, Math.max(0, y));
  const x0 = Math.floor(fx);
  const y0 = Math.floor(fy);
  const tx = fx - x0;
  const ty = fy - y0;
  const d = src.data;
  const i00 = (y0 * w + x0) * 4;
  const i10 = i00 + 4;
  const i01 = i00 + w * 4;
  const i11 = i01 + 4;
  for (let c = 0; c < 3; c++) {
    const top = d[i00 + c] * (1 - tx) + d[i10 + c] * tx;
    const bot = d[i01 + c] * (1 - tx) + d[i11 + c] * tx;
    out[o + c] = top * (1 - ty) + bot * ty;
  }
  out[o + 3] = 255;
}

function applyWarp(src: ImageData, dst: ImageData, ox: number, oy: number, op: WarpOp) {
  const w = src.width;
  const h = src.height;
  const x0 = Math.max(0, Math.floor(op.cx - op.r - ox));
  const x1 = Math.min(w - 1, Math.ceil(op.cx + op.r - ox));
  const y0 = Math.max(0, Math.floor(op.cy - op.r - oy));
  const y1 = Math.min(h - 1, Math.ceil(op.cy + op.r - oy));
  const r2 = op.r * op.r;
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const dx = x + ox - op.cx;
      const dy = y + oy - op.cy;
      const d2 = dx * dx + dy * dy;
      if (d2 >= r2) continue;
      const t = 1 - Math.sqrt(d2) / op.r;
      const t2 = t * t;
      let sx = x;
      let sy = y;
      if (op.kind === "bulge") {
        const k = 1 - op.strength * t2;
        sx = op.cx + dx * k - ox;
        sy = op.cy + dy * k - oy;
      } else if (op.kind === "pinch") {
        sx = op.cx + dx * (1 + op.strength * t2) - ox;
        sy = op.cy + dy * (1 + op.strength * 0.5 * t2) - oy;
      } else {
        sx = x + op.dir * op.strength * op.r * t2;
      }
      sample(src, sx, sy, dst.data, (y * w + x) * 4);
    }
  }
}

function dist(a: Pt, b: Pt) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}
function lerpPt(a: Pt, b: Pt, t: number): Pt {
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
}

function applyBeauty(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  face: FaceLandmarks,
  beauty: BeautySettings
) {
  if (face.length < 468) return;
  const P = (i: number): Pt => ({ x: face[i].x * w, y: face[i].y * h });

  const ops: WarpOp[] = [];

  if (beauty.eye > 0) {
    const s = 0.38 * (beauty.eye / 100);
    for (const [a, b] of [
      [33, 133],
      [362, 263],
    ]) {
      const c = lerpPt(P(a), P(b), 0.5);
      ops.push({ cx: c.x, cy: c.y, r: dist(P(a), P(b)) * 1.35, kind: "bulge", strength: s, dir: 0 });
    }
  }
  if (beauty.nose > 0) {
    // Nostril wings (콧볼): pull each wing inward toward the nose center.
    // 0 = original, higher = smaller wings.
    const tip = P(4);
    const noseW = dist(P(129), P(358));
    const s = 0.5 * (beauty.nose / 100);
    const leftIsSmallerX = P(129).x < P(358).x;
    const wings: [Pt, number][] = [
      [P(129), leftIsSmallerX ? -1 : 1],
      [P(358), leftIsSmallerX ? 1 : -1],
    ];
    for (const [wing, dir] of wings) {
      const c = lerpPt(wing, tip, 0.2);
      ops.push({ cx: c.x, cy: c.y, r: noseW * 0.55, kind: "inward", strength: s, dir });
    }
  }
  if (ops.length === 0) return;

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const op of ops) {
    minX = Math.min(minX, op.cx - op.r);
    minY = Math.min(minY, op.cy - op.r);
    maxX = Math.max(maxX, op.cx + op.r);
    maxY = Math.max(maxY, op.cy + op.r);
  }
  const bx = Math.max(0, Math.floor(minX));
  const by = Math.max(0, Math.floor(minY));
  const bw = Math.min(w, Math.ceil(maxX)) - bx;
  const bh = Math.min(h, Math.ceil(maxY)) - by;
  if (bw <= 2 || bh <= 2) return;

  const src = ctx.getImageData(bx, by, bw, bh);
  const dst = new ImageData(new Uint8ClampedArray(src.data), bw, bh);
  for (const op of ops) applyWarp(src, dst, bx, by, op);
  ctx.putImageData(dst, bx, by);
}

/* ------------------------------------------------------------------ */
/* Stickers (custom transparent bird PNG + translucent pink heart art) */
/* ------------------------------------------------------------------ */

let birdStickerImg: HTMLImageElement | null = null;
let birdStickerLoading = false;

function getBirdStickerImage(): HTMLImageElement | null {
  if (typeof window === "undefined") return null;
  if (birdStickerImg && birdStickerImg.complete && birdStickerImg.naturalWidth > 0) {
    return birdStickerImg;
  }
  if (!birdStickerLoading) {
    birdStickerLoading = true;
    const img = new Image();
    img.src = "/stickers/bird.png?v=2";
    img.onload = () => {
      birdStickerImg = img;
    };
  }
  return null;
}

function drawSoftHeart(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  rot: number,
  alpha: number,
  deep = false
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.globalAlpha = alpha;

  const s = size;
  ctx.beginPath();
  ctx.moveTo(0, s * 0.42);
  ctx.bezierCurveTo(s * 0.72, s * 0.02, s * 0.68, -s * 0.56, 0, -s * 0.22);
  ctx.bezierCurveTo(-s * 0.68, -s * 0.56, -s * 0.72, s * 0.02, 0, s * 0.42);
  ctx.closePath();

  // Muted dusty-rose / desaturated pastel pink tones
  const grad = ctx.createRadialGradient(-s * 0.15, -s * 0.18, s * 0.05, 0, 0, s * 0.75);
  if (deep) {
    grad.addColorStop(0, "#cf8fa0");
    grad.addColorStop(1, "#ad6d80");
  } else {
    grad.addColorStop(0, "#deb0bc");
    grad.addColorStop(1, "#c48a9b");
  }
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.restore();
}

function drawSticker(ctx: CanvasRenderingContext2D, id: StickerId) {
  const t = typeof performance !== "undefined" ? performance.now() / 1000 : 0;
  ctx.save();
  if (id === "bird") {
    const img = getBirdStickerImage();
    if (img) {
      // 5 birds orbiting in a 3D halo circle around the top of the head
      // Crop the clean center flying bird sprite from bird.png (213x52)
      const sx = 78;
      const sy = 20;
      const sw = 44;
      const sh = 31;
      const aspect = sw / sh;
      const numBirds = 5;
      const orbitRx = 0.6;
      const orbitRy = 0.13;

      const birds = Array.from({ length: numBirds }, (_, i) => {
        const angle = t * 1.05 + (i * Math.PI * 2) / numBirds;
        const depth = (Math.sin(angle) + 1) * 0.5; // 0 = back, 1 = front
        return { i, angle, depth };
      }).sort((a, b) => a.depth - b.depth);

      for (const { i, angle, depth } of birds) {
        const bx = Math.cos(angle) * orbitRx;
        const bob = Math.sin(t * 4.2 + i * 1.4) * 0.014;
        const by = -0.34 + Math.sin(angle) * orbitRy + bob;
        const birdW = 0.43 * (0.65 + 0.44 * depth);
        const birdH = birdW / aspect;
        // Center bird sprite faces right; flip horizontally when orbiting leftward
        const dir = -Math.sin(angle) >= 0 ? 1 : -1;
        const flutterY = 0.95 + Math.sin(t * 5.2 + i * 1.7) * 0.06;

        ctx.save();
        ctx.translate(bx, by);
        ctx.globalAlpha = 0.65 + 0.35 * depth;
        ctx.scale(dir, flutterY);
        ctx.drawImage(img, sx, sy, sw, sh, -birdW / 2, -birdH / 2, birdW, birdH);
        ctx.restore();
      }
    }
  } else if (id === "heart") {
    // Animated translucent muted-pink heart cluster
    ctx.translate(0, -0.34);
    const scale = 1.9;
    const hearts: [number, number, number, number, number, boolean][] = [
      // [nx (-0.5..0.5), ny (-0.2..0.2), size, rot, alpha, deep]
      [-0.41, 0.08, 0.17, -0.14, 0.44, false],
      [-0.31, -0.02, 0.2, -0.06, 0.62, false],
      [-0.32, 0.14, 0.08, 0.06, 0.85, true],
      [-0.2, 0.08, 0.085, -0.08, 0.85, true],
      [-0.14, 0.08, 0.036, -0.05, 0.85, true],
      [-0.09, -0.05, 0.18, 0.04, 0.72, false],
      [0.09, 0.08, 0.04, 0.02, 0.85, true],
      [0.22, -0.13, 0.2, 0.0, 0.3, false],
      [0.39, -0.06, 0.23, 0.1, 0.2, false],
      [0.27, 0.0, 0.2, 0.1, 0.72, false],
      [0.31, 0.1, 0.16, 0.08, 0.8, true],
    ];
    hearts.forEach(([nx, ny, s, rot, a, deep], idx) => {
      const phase = idx * 0.85;
      const dx = Math.cos(t * 1.6 + phase) * 0.014;
      const dy = Math.sin(t * 2.3 + phase) * 0.026;
      const pulse = 1 + Math.sin(t * 2.8 + phase) * 0.055;
      const dRot = Math.sin(t * 1.9 + phase) * 0.06;
      drawSoftHeart(ctx, (nx + dx) * scale, (ny + dy) * scale, s * pulse * scale, rot + dRot, a, deep);
    });
  }
  ctx.restore();
}

function applySticker(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  face: FaceLandmarks,
  id: StickerId
) {
  if (face.length < 468) return;
  let a = { x: face[234].x * w, y: face[234].y * h };
  let b = { x: face[454].x * w, y: face[454].y * h };
  if (a.x > b.x) [a, b] = [b, a];
  const faceW = dist(a, b);
  if (faceW < 8) return;
  const angle = Math.atan2(b.y - a.y, b.x - a.x);
  const top = { x: face[10].x * w, y: face[10].y * h };
  ctx.save();
  ctx.translate(top.x, top.y);
  ctx.rotate(angle);
  ctx.scale(faceW, faceW);
  drawSticker(ctx, id);
  ctx.restore();
}

/**
 * Applies beauty warp + sticker for every detected face onto a canvas context.
 * Safe to call with an empty face list (no-op).
 */
export function applyFaceEffects(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  faces: FaceLandmarks[],
  cfg: FaceEffectsConfig
): void {
  if (faces.length === 0) return;
  try {
    const beautyOn = cfg.beauty.enabled && (cfg.beauty.eye > 0 || cfg.beauty.nose > 0);
    for (const face of faces) {
      if (beautyOn) applyBeauty(ctx, w, h, face, cfg.beauty);
    }
    if (cfg.stickerId !== "none") {
      for (const face of faces) applySticker(ctx, w, h, face, cfg.stickerId);
    }
  } catch {
    // Effects must never break capture; ignore and keep the plain frame.
  }
}
