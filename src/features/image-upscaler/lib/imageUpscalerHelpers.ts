import {
  createCanvas,
  getAspectFitScale,
} from "../../../shared/lib/canvasUtils.js";
import type { ResizePassOptions } from "./upscalerTypes.js";

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function getTimestamp(): number {
  return Math.floor(Date.now() / 1000);
}

export function drawCanvasSurface(
  target: HTMLCanvasElement | null,
  source: HTMLCanvasElement | null,
): void {
  if (!target || !source) return;

  // NOTE: original JS assumed a 2D context is always available; a null context
  // would throw at runtime either way, so the non-null assertion preserves behavior.
  const context = target.getContext("2d")!;
  target.width = source.width;
  target.height = source.height;
  context.clearRect(0, 0, target.width, target.height);
  context.drawImage(source, 0, 0);
}

export function fitCanvasToMaxDimension(
  sourceCanvas: HTMLCanvasElement,
  maxDimension: number,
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
  const context = canvas.getContext("2d")!;
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = "high";
  context.drawImage(sourceCanvas, 0, 0, canvas.width, canvas.height);
  return canvas;
}

export function resizeCanvas(
  sourceCanvas: HTMLCanvasElement,
  width: number,
  height: number,
  options: ResizePassOptions = {},
): HTMLCanvasElement {
  const canvas = createCanvas(
    Math.max(1, Math.round(width)),
    Math.max(1, Math.round(height)),
  );
  const context = canvas.getContext("2d")!;
  context.imageSmoothingEnabled = options.imageSmoothingEnabled ?? true;
  context.imageSmoothingQuality = options.imageSmoothingQuality || "high";
  context.drawImage(sourceCanvas, 0, 0, canvas.width, canvas.height);
  return canvas;
}

export async function ensureTensorflowBackend() {
  const tf = await import("@tensorflow/tfjs");
  await tf.ready();

  if (tf.getBackend() === "cpu") {
    try {
      await tf.setBackend("webgl");
    } catch {
      await tf.setBackend("cpu");
    }
  }

  return tf;
}

export function progressiveUpscale(
  sourceCanvas: HTMLCanvasElement,
  scale: number,
  options: ResizePassOptions = {},
): HTMLCanvasElement {
  const maxStep = options.maxStep || 2;
  let current = sourceCanvas;
  let remaining = scale;

  while (remaining > 1.001) {
    const step = remaining > maxStep ? maxStep : remaining;
    current = resizeCanvas(current, current.width * step, current.height * step, {
      imageSmoothingEnabled: options.imageSmoothingEnabled ?? true,
      imageSmoothingQuality: options.imageSmoothingQuality || "high",
    });
    remaining /= step;
  }

  return current;
}

export function formatDuration(milliseconds: number): string {
  if (!Number.isFinite(milliseconds)) {
    return "-";
  }

  if (milliseconds < 1000) {
    return `${Math.round(milliseconds)} ms`;
  }

  return `${(milliseconds / 1000).toFixed(1)} s`;
}

/** What an export-progress surface renders from one `onStatus` emission. */
export interface UpscaleProgressState {
  /** The stage line, verbatim from the stream (never synthesized). */
  message: string;
  /** `message` without its trailing percent, for de-duplicated announcements. */
  stage: string;
  /** Measured inference progress, 0-100, or `null` when the stage is unmeasurable. */
  percent: number | null;
}

/**
 * Fold one progress emission into renderable state (A8-C5).
 *
 * The rule this encodes is the honest one: a stage that arrives without a
 * number has no number. `percent` is therefore reset to `null` rather than
 * carrying the previous value forward — measured on the real pipeline,
 * post-processing runs with no progress at all after inference reported 100%,
 * so inheriting it would park a determinate bar on an operation that has
 * minutes left. The surface renders that `null` as indeterminate.
 *
 * The fraction is clamped and rounded, not validated away: the library can
 * overshoot (a final patch landing past 1.0) and a bar wider than its track is
 * a rendering bug, not a measurement.
 */
export function upscaleProgressState(
  message: string,
  percent: number | undefined,
): UpscaleProgressState {
  const measured =
    typeof percent === "number" && Number.isFinite(percent)
      ? Math.round(clamp(percent, 0, 1) * 100)
      : null;

  return {
    message,
    stage: message.replace(/ \d+(?:\.\d+)?%$/, ""),
    percent: measured,
  };
}
