import type { ImageFormat } from "../../../shared/lib/exportTypes.js";
import { IMAGE_FORMAT_MIME } from "../../../shared/lib/exportTypes.js";
import { createCanvas } from "../../../shared/lib/canvasUtils.js";

/**
 * EX-01: the target-size search.
 *
 * The promise is measured, never advertised: encode, compare `blob.size` to
 * the target, keep the best that fits. Quality is binary-searched because a
 * lossy encoder's size is monotonic in quality; when even the floor quality
 * does not fit at full size the search steps the dimensions down and tries
 * again. PNG has no quality knob, so its only lever is the same dimension
 * step — the search says so instead of pretending.
 *
 * The `blob.type` check is not paranoia. A `canvas.toBlob` request for an
 * encoder the browser lacks does not throw: it hands back a PNG with the
 * requested call looking like it worked (measured on this app's own Chromium
 * with `image/avif`). Every attempt is therefore judged by what the blob
 * actually is, and a fallback ends the search instead of binary-searching a
 * parameter the fallback encoder ignores.
 */

export const QUALITY_MIN = 0.05;
export const QUALITY_MAX = 0.95;
/** Search stops when the quality window is this narrow. */
export const QUALITY_EPSILON = 0.02;
/** Dimensions step down by this factor per pass; the floor is 1/5 of the source. */
export const SCALE_STEP = 0.8;
export const MIN_SCALE = 0.2;

/** Trials until the window closes, plus the explicit floor attempt. */
export function qualityTrialsPerPass(): number {
  let span = QUALITY_MAX - QUALITY_MIN;
  let trials = 0;
  while (span > QUALITY_EPSILON) {
    span /= 2;
    trials += 1;
  }
  return trials;
}

export type SearchProgress = {
  /** Encodes finished in the current pass. */
  done: number;
  /** Encodes this pass can perform — the denominator the bar measures against. */
  planned: number;
  /** The stage the job actually reached, including the pass and its scale. */
  stage: string;
};

export type CompressionOutcome = {
  blob: Blob;
  /** The quality of the kept encode; `null` when the encoder ignored quality. */
  quality: number | null;
  scale: number;
  width: number;
  height: number;
  /** What the blob really is (`blob.type`), not what was requested. */
  encodedType: string;
  /** True when the browser silently substituted another encoder. */
  encoderFallback: boolean;
  reachedTarget: boolean;
};

/** Test seam: the app's real path passes `exportCanvasToBlob`. */
export type CanvasEncoder = (
  canvas: HTMLCanvasElement,
  format: ImageFormat,
  quality: number,
) => Promise<Blob>;

export class SearchCancelledError extends Error {
  constructor() {
    super("The compression search was superseded by a newer job.");
    this.name = "SearchCancelledError";
  }
}

export type SearchOptions = {
  encode: CanvasEncoder;
  onProgress?: (progress: SearchProgress) => void;
  shouldCancel?: () => boolean;
};

function scaledCanvas(
  source: HTMLCanvasElement,
  scale: number,
): HTMLCanvasElement {
  if (scale >= 1) return source;
  const target = createCanvas(source.width * scale, source.height * scale);
  const ctx = target.getContext("2d");
  if (!ctx) throw new Error("Unable to acquire 2D canvas context");
  ctx.drawImage(source, 0, 0, target.width, target.height);
  return target;
}

function checkCancelled(shouldCancel: (() => boolean) | undefined): void {
  if (shouldCancel?.()) throw new SearchCancelledError();
}

type PassResult =
  | { kind: "fit"; outcome: CompressionOutcome }
  | { kind: "floor"; best: CompressionOutcome }
  | { kind: "fallback"; outcome: CompressionOutcome };

/** What one encode did: fit the target, missed it, or the encoder was a fallback. */
type Attempt = { kind: "fit" } | { kind: "floor" } | { kind: "fallback"; outcome: CompressionOutcome };

async function runPass(
  source: HTMLCanvasElement,
  format: ImageFormat,
  scale: number,
  pass: number,
  targetBytes: number,
  options: SearchOptions,
  trialsThisPass: number,
): Promise<PassResult> {
  const canvas = scaledCanvas(source, scale);
  const stage =
    scale < 1
      ? `Pass ${pass} — searching encodings at ${Math.round(scale * 100)}% size`
      : `Pass ${pass} — searching encodings at full size`;

  const buildOutcome = (blob: Blob, quality: number | null): CompressionOutcome => ({
    blob,
    quality,
    scale,
    width: canvas.width,
    height: canvas.height,
    encodedType: blob.type,
    encoderFallback: blob.type !== IMAGE_FORMAT_MIME[format],
    reachedTarget: blob.size <= targetBytes,
  });

  let done = 0;
  let best: CompressionOutcome | null = null;
  let floor: CompressionOutcome | null = null;

  const attempt = async (quality: number): Promise<Attempt> => {
    checkCancelled(options.shouldCancel);
    const blob = await options.encode(canvas, format, quality);
    done += 1;
    options.onProgress?.({ done, planned: trialsThisPass, stage });
    if (blob.type !== IMAGE_FORMAT_MIME[format]) {
      return { kind: "fallback", outcome: buildOutcome(blob, null) };
    }
    const outcome = buildOutcome(blob, quality);
    if (outcome.reachedTarget) {
      if (best === null || outcome.quality! > best.quality!) best = outcome;
      return { kind: "fit" };
    }
    if (floor === null || blob.size < floor.blob.size) floor = outcome;
    return { kind: "floor" };
  };

  if (format === "png") {
    // Lossless: quality is ignored, so the pass is a single encode.
    const verdict = await attempt(QUALITY_MAX);
    if (verdict.kind === "fallback") return verdict;
    return verdict.kind === "fit"
      ? { kind: "fit", outcome: best! }
      : { kind: "floor", best: floor! };
  }

  let lo = QUALITY_MIN;
  let hi = QUALITY_MAX;
  while (hi - lo > QUALITY_EPSILON) {
    const verdict = await attempt((lo + hi) / 2);
    if (verdict.kind === "fallback") return verdict;
    if (verdict.kind === "fit") lo = (lo + hi) / 2;
    else hi = (lo + hi) / 2;
  }

  if (best !== null) return { kind: "fit", outcome: best };

  // One explicit floor attempt: the binary midpoints alone cannot prove the
  // smallest encode does not fit.
  const floorVerdict = await attempt(QUALITY_MIN);
  if (floorVerdict.kind === "fallback") return floorVerdict;
  if (best !== null) return { kind: "fit", outcome: best };
  return { kind: "floor", best: floor! };
}

/**
 * Search for the best encode of `source` no larger than `targetBytes`.
 * Returns the best found even when the target is unreachable — with
 * `reachedTarget: false`, so the UI can say so instead of lying about a file.
 */
export async function compressToTarget(
  source: HTMLCanvasElement,
  format: ImageFormat,
  targetBytes: number,
  options: SearchOptions,
): Promise<CompressionOutcome> {
  const perLossyPass = qualityTrialsPerPass() + 1;
  const perPass = format === "png" ? 1 : perLossyPass;

  let scale = 1;
  let pass = 1;
  let floor: CompressionOutcome;

  for (;;) {
    const result = await runPass(
      source,
      format,
      scale,
      pass,
      targetBytes,
      options,
      perPass,
    );
    if (result.kind === "fit") return result.outcome;
    if (result.kind === "fallback") return result.outcome;
    floor = result.best;
    const nextScale = Math.max(MIN_SCALE, scale * SCALE_STEP);
    if (nextScale <= MIN_SCALE && scale <= MIN_SCALE) {
      return floor;
    }
    scale = nextScale;
    pass += 1;
  }
}

/** Filename extension for what the browser actually encoded. */
export function extensionForType(mime: string): string {
  switch (mime) {
    case "image/jpeg":
      return "jpg";
    case "image/webp":
      return "webp";
    case "image/png":
      return "png";
    default:
      return "img";
  }
}

/** The label the result lines show for the real encoding. */
export function labelForType(mime: string): string {
  switch (mime) {
    case "image/jpeg":
      return "JPEG";
    case "image/webp":
      return "WebP";
    case "image/png":
      return "PNG";
    default:
      return mime;
  }
}
