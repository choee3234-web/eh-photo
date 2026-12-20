"use client";

import * as React from "react";

interface CustomColorPaletteProps {
  color: string;
  onChange: (hex: string) => void;
  onClose: () => void;
}

function hsvToHex(h: number, s: number, v: number): string {
  const c = v * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = v - c;
  let r = 0;
  let g = 0;
  let b = 0;

  if (h < 60) {
    r = c;
    g = x;
  } else if (h < 120) {
    r = x;
    g = c;
  } else if (h < 180) {
    g = c;
    b = x;
  } else if (h < 240) {
    g = x;
    b = c;
  } else if (h < 300) {
    r = x;
    b = c;
  } else {
    r = c;
    b = x;
  }

  const toHex = (n: number) =>
    Math.round((n + m) * 255)
      .toString(16)
      .padStart(2, "0");

  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

function hexToHsv(hex: string): { h: number; s: number; v: number } {
  const clean = hex.replace("#", "");
  if (clean.length !== 6) return { h: 0, s: 1, v: 1 };
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;

  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;

  let h = 0;
  if (d !== 0) {
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h = Math.round(h * 60);
    if (h < 0) h += 360;
  }

  const s = max === 0 ? 0 : d / max;
  return { h, s, v: max };
}

export function CustomColorPalette({
  color,
  onChange,
  onClose,
}: CustomColorPaletteProps) {
  const [hsv, setHsv] = React.useState(() => hexToHsv(color));
  const svBoxRef = React.useRef<HTMLDivElement | null>(null);
  const hueBarRef = React.useRef<HTMLDivElement | null>(null);
  const draggingSvRef = React.useRef(false);
  const draggingHueRef = React.useRef(false);

  const updateSvFromPointer = (clientX: number, clientY: number) => {
    const el = svBoxRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const s = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    const v = Math.max(0, Math.min(1, 1 - (clientY - rect.top) / rect.height));
    setHsv((prev) => {
      const next = { ...prev, s, v };
      onChange(hsvToHex(next.h, next.s, next.v));
      return next;
    });
  };

  const updateHueFromPointer = (clientY: number) => {
    const el = hueBarRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientY - rect.top) / rect.height));
    const h = Math.round(ratio * 360);
    setHsv((prev) => {
      const next = { ...prev, h };
      onChange(hsvToHex(next.h, next.s, next.v));
      return next;
    });
  };

  const pureHueColor = hsvToHex(hsv.h, 1, 1);
  const currentHex = hsvToHex(hsv.h, hsv.s, hsv.v);

  return (
    <div className="mt-2 rounded-xl border border-white/15 bg-zinc-900 p-3 shadow-2xl">
      <div className="flex items-stretch gap-2.5">
        {/* 2D Saturation / Value gradient square */}
        <div
          ref={svBoxRef}
          onPointerDown={(e) => {
            draggingSvRef.current = true;
            e.currentTarget.setPointerCapture(e.pointerId);
            updateSvFromPointer(e.clientX, e.clientY);
          }}
          onPointerMove={(e) => {
            if (draggingSvRef.current) {
              updateSvFromPointer(e.clientX, e.clientY);
            }
          }}
          onPointerUp={() => {
            draggingSvRef.current = false;
          }}
          className="relative h-36 flex-1 cursor-crosshair touch-none overflow-hidden rounded-lg ring-1 ring-white/15"
          style={{ backgroundColor: pureHueColor }}
        >
          <div
            className="absolute inset-0"
            style={{ background: "linear-gradient(to right, #ffffff, transparent)" }}
          />
          <div
            className="absolute inset-0"
            style={{ background: "linear-gradient(to top, #000000, transparent)" }}
          />
          <span
            className="pointer-events-none absolute size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-[0_0_4px_rgba(0,0,0,0.85)]"
            style={{
              left: `${hsv.s * 100}%`,
              top: `${(1 - hsv.v) * 100}%`,
            }}
          />
        </div>

        {/* Vertical rainbow Hue slider */}
        <div
          ref={hueBarRef}
          onPointerDown={(e) => {
            draggingHueRef.current = true;
            e.currentTarget.setPointerCapture(e.pointerId);
            updateHueFromPointer(e.clientY);
          }}
          onPointerMove={(e) => {
            if (draggingHueRef.current) {
              updateHueFromPointer(e.clientY);
            }
          }}
          onPointerUp={() => {
            draggingHueRef.current = false;
          }}
          className="relative h-36 w-5 shrink-0 cursor-ns-resize touch-none overflow-hidden rounded-md ring-1 ring-white/15"
          style={{
            background:
              "linear-gradient(to bottom, #ff0000 0%, #ffff00 17%, #00ff00 33%, #00ffff 50%, #0000ff 67%, #ff00ff 83%, #ff0000 100%)",
          }}
        >
          <span
            className="pointer-events-none absolute inset-x-0 h-1.5 -translate-y-1/2 border border-zinc-900 bg-white shadow"
            style={{ top: `${(hsv.h / 360) * 100}%` }}
          />
        </div>
      </div>

      <div className="mt-2.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span
            className="size-5 rounded-full border border-white/25"
            style={{ backgroundColor: currentHex }}
          />
          <span className="font-mono text-[11px] uppercase text-zinc-300">
            {currentHex}
          </span>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="rounded-full bg-white/10 px-2.5 py-1 text-[11px] font-medium text-zinc-200 hover:bg-white/20"
        >
          완료
        </button>
      </div>
    </div>
  );
}
