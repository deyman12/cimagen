/**
 * Background blur planning and compositing.
 *
 * The segmentation itself is not reimplemented here: the subject cut-out
 * comes from the background remover's own pipeline (its transparent-mode
 * result), through the cross-feature surface that slice publishes. What
 * this lib owns is the portrait composite on top of that cut-out:
 *
 * - the background is the source photo, blurred by two smooth resamples
 *   through a small intermediate canvas — the same approximation the
 *   redact brush uses — so the preview and the export share one engine
 *   and neither depends on `CanvasRenderingContext2D.filter`;
 * - an optional flat dim darkens that blurred background so the subject
 *   stands further forward;
 * - the sharp subject is drawn over the top, its alpha (feathering
 *   included) coming straight from the removal result.
 *
 * The strength slider is a percentage; the pure helpers below map it to
 * the resample divisor and the intermediate size, which is what the unit
 * suite pins.
 */

import { createCanvas } from "../../../shared/lib/canvasUtils.js";

export interface BackgroundBlurSettings {
  /** Blur strength, 0..100 percent. */
  blurStrength: number;
  /** Background dim, 0..70 percent of black laid over the blur. */
  dim: number;
}

export const DEFAULT_BACKGROUND_BLUR_SETTINGS: BackgroundBlurSettings = {
  blurStrength: 55,
  dim: 0,
};

/** Resample divisor range the strength percentage maps across. */
export const BLUR_DIVISOR_MIN = 2;
export const BLUR_DIVISOR_MAX = 42;

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value));

/** Map the strength percentage (0..100) to a resample divisor (2..42). */
export function blurDivisor(strengthPercent: number): number {
  const percent = clamp(Math.round(strengthPercent), 0, 100);
  return Math.round(
    BLUR_DIVISOR_MIN +
      (percent / 100) * (BLUR_DIVISOR_MAX - BLUR_DIVISOR_MIN),
  );
}

/** The intermediate size one resample pass shrinks the source to. */
export function blurPassSize(
  width: number,
  height: number,
  divisor: number,
): { width: number; height: number } {
  const safeDivisor = Math.max(1, divisor);
  return {
    width: Math.max(1, Math.round(width / safeDivisor)),
    height: Math.max(1, Math.round(height / safeDivisor)),
  };
}

/** The black overlay alpha for a dim percentage (0..70). */
export function dimAlpha(dimPercent: number): number {
  return clamp(dimPercent, 0, 70) / 100;
}

/**
 * A blurred copy of the source: downscale with smoothing on, then draw
 * back up twice — the redact brush's two-pass approximation of a
 * gaussian blur.
 */
export function blurCanvasCopy(
  source: HTMLCanvasElement,
  divisor: number,
): HTMLCanvasElement {
  const smallSize = blurPassSize(source.width, source.height, divisor);
  const small = createCanvas(smallSize.width, smallSize.height);
  const smallContext = small.getContext("2d");
  if (!smallContext) return source;
  smallContext.imageSmoothingEnabled = true;
  smallContext.drawImage(source, 0, 0, smallSize.width, smallSize.height);

  const out = createCanvas(source.width, source.height);
  const context = out.getContext("2d");
  if (!context) return source;
  context.imageSmoothingEnabled = true;
  context.drawImage(small, 0, 0, source.width, source.height);
  context.drawImage(small, 0, 0, source.width, source.height);
  return out;
}

/**
 * Compose the portrait effect into `target`: blurred (and optionally
 * dimmed) original first, the sharp subject cut-out over it. `subject`
 * is the removal pipeline's transparent-mode canvas; the pipeline works
 * at its own size, so the subject is drawn to fill the target — the
 * composite always lands at the original's full dimensions.
 */
export function renderBackgroundBlur(
  target: HTMLCanvasElement,
  original: HTMLCanvasElement,
  subject: HTMLCanvasElement,
  settings: BackgroundBlurSettings,
): void {
  target.width = original.width;
  target.height = original.height;
  const context = target.getContext("2d");
  if (!context) throw new Error("Unable to acquire 2D canvas context.");
  context.drawImage(
    blurCanvasCopy(original, blurDivisor(settings.blurStrength)),
    0,
    0,
  );
  const alpha = dimAlpha(settings.dim);
  if (alpha > 0) {
    context.fillStyle = `rgba(0, 0, 0, ${alpha})`;
    context.fillRect(0, 0, target.width, target.height);
  }
  context.drawImage(subject, 0, 0, target.width, target.height);
}
