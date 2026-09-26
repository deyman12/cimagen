// Pixel/index reads below are in-range by construction; `!`/`?? 0` only satisfy
// noUncheckedIndexedAccess and never alter the underlying math.
import { createCanvas } from "../../../shared/lib/canvasUtils.js";

export interface Rgb {
  r: number;
  g: number;
  b: number;
}

export interface PixelColor extends Rgb {
  a?: number;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function hexToRgb(hex: string): Rgb {
  const value = hex.replace("#", "");
  const normalized =
    value.length === 3
      ? value
          .split("")
          .map((character) => character + character)
          .join("")
      : value;

  return {
    r: Number.parseInt(normalized.slice(0, 2), 16),
    g: Number.parseInt(normalized.slice(2, 4), 16),
    b: Number.parseInt(normalized.slice(4, 6), 16),
  };
}

export function rgbToHex(red: number, green: number, blue: number): string {
  return `#${[red, green, blue]
    .map((value) =>
      clamp(Math.round(value), 0, 255).toString(16).padStart(2, "0"),
    )
    .join("")}`;
}

export function colorDistance(left: Rgb, right: Rgb): number {
  return Math.sqrt(
    (left.r - right.r) ** 2 + (left.g - right.g) ** 2 + (left.b - right.b) ** 2,
  );
}

export function resolveBackgroundValue(
  background: string,
  customBackground: string,
): string {
  return background === "custom" ? customBackground : background;
}

export function getTimestamp(): number {
  return Math.floor(Date.now() / 1000);
}

export function drawCanvasSurface(
  target: HTMLCanvasElement | null,
  source: HTMLCanvasElement | null,
): void {
  if (!target || !source) {
    return;
  }

  const ctx = target.getContext("2d")!; // NOTE: throws on null ctx like pre-migration
  target.width = source.width;
  target.height = source.height;
  ctx.clearRect(0, 0, target.width, target.height);
  ctx.drawImage(source, 0, 0);
}

export function resizeCanvas(
  sourceCanvas: HTMLCanvasElement,
  width: number,
  height: number,
  smoothing = true,
): HTMLCanvasElement {
  const canvas = createCanvas(
    Math.max(1, Math.round(width)),
    Math.max(1, Math.round(height)),
  );
  const ctx = canvas.getContext("2d")!; // NOTE: throws on null ctx like pre-migration
  ctx.imageSmoothingEnabled = smoothing;
  ctx.imageSmoothingQuality = smoothing ? "high" : "low";
  ctx.drawImage(sourceCanvas, 0, 0, canvas.width, canvas.height);
  return canvas;
}

export function readFileAsDataUrl(
  file: File,
): Promise<string | null> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    // NOTE: readAsDataURL always yields a string result; cast preserves the
    // original `event.target?.result || null` behaviour for a typed signature.
    reader.onload = (event) =>
      resolve((event.target?.result as string | null) ?? null);
    reader.onerror = () =>
      reject(new Error("Failed to read the file. Please try again."));
    reader.readAsDataURL(file);
  });
}
