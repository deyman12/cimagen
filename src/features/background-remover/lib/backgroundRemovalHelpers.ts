/**
 * Background-removal canvas/file helpers (formerly utils/background-remover/
 * backgroundRemovalHelpers.js — behavior unchanged, types added).
 * Pixel-safe reads elsewhere use `?? 0` (noUncheckedIndexedAccess) because the
 * loops are index-bounded and can never read out of range.
 */
import {
  createCanvas,
  getAspectFitScale,
} from "../../../shared/lib/canvasUtils.js";

export function getTimestamp(): number {
  return Math.floor(Date.now() / 1000);
}

export function drawCanvasSurface(
  target: HTMLCanvasElement | null,
  source: HTMLCanvasElement | null,
): void {
  if (!target || !source) return;

  // NOTE: `!` — a null 2D context would already have thrown a TypeError in the
  // original JS; keeping the non-null assertion preserves that behavior.
  const context = target.getContext("2d")!;
  target.width = source.width;
  target.height = source.height;
  context.clearRect(0, 0, target.width, target.height);
  context.drawImage(source, 0, 0);
}

export function fitCanvasToMaxDimension(
  sourceCanvas: HTMLCanvasElement,
  maxDimension: number | undefined,
): HTMLCanvasElement {
  if (
    !maxDimension ||
    Math.max(sourceCanvas.width, sourceCanvas.height) <= maxDimension
  ) {
    return sourceCanvas;
  }

  const scale = getAspectFitScale(
    sourceCanvas.width,
    sourceCanvas.height,
    maxDimension,
    maxDimension,
  );
  const canvas = createCanvas(
    Math.max(1, Math.round(sourceCanvas.width * scale)),
    Math.max(1, Math.round(sourceCanvas.height * scale)),
  );
  // NOTE: `!` — same rationale as drawCanvasSurface above.
  const context = canvas.getContext("2d")!;
  context.drawImage(sourceCanvas, 0, 0, canvas.width, canvas.height);
  return canvas;
}

export function loadImageElement(
  src: string,
  errorMessage = "Failed to load image.",
): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error(errorMessage));
    image.src = src;
  });
}

export function readFileAsDataUrl(file: File): Promise<string | null> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    // NOTE: readAsDataURL always yields a string; the narrowing mirrors the
    // original `|| null` falsy handling (same pattern as svg/ico slices).
    reader.onload = (event) => {
      const result = event.target?.result;
      resolve(typeof result === "string" ? result : null);
    };
    reader.onerror = () =>
      reject(new Error("Failed to read the file. Please try again."));
    reader.readAsDataURL(file);
  });
}
