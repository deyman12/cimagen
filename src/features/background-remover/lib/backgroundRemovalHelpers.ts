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

/**
 * Downscale to fit the longest edge inside `maxDimension`, keeping whatever
 * smoothing the context defaults to.
 *
 * Deliberately *not* the shared `fitCanvasToMaxDimension`, which it otherwise
 * mirrors: that one asks for `imageSmoothingQuality = "high"` and this one never
 * sets it, so the two resample the same picture at different quality. The
 * segmentation input a model sees is chosen by this feature, not by a cleanup
 * row (IN-03 item 3 census), so the difference ships on purpose — and the name
 * says so instead of colliding with the owner.
 */
export function fitCanvasToMaxDimensionDefaultSmoothing(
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
  // NOTE: `!` — the same frozen null-context behavior as the shared
  // `drawCanvasSurface` this file used to also define.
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
