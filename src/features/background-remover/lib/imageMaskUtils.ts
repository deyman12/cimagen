/**
 * Mask extraction / manipulation utilities (formerly utils/background-remover/
 * imageMaskUtils.js — behavior unchanged, types added).
 * All pixel/mask index reads use `?? 0`: the loops are length-bounded so an
 * out-of-range read is impossible at runtime; the fallback only satisfies
 * noUncheckedIndexedAccess.
 */
import { createCanvas } from "../../../shared/lib/canvasUtils.js";

export type MaskResult = {
  mask: Uint8ClampedArray;
  width: number;
  height: number;
};

export type ExtractMaskOptions = {
  threshold?: number;
  softness?: number;
};

/** Minimal structural views of MediaPipe MLImage / SegmentationResult. */
export interface ConfidenceMaskLike {
  width: number;
  height: number;
  getAsFloat32Array?: () => Float32Array;
  close?: () => void;
}

export interface CategoryMaskLike {
  width: number;
  height: number;
  getAsUint8Array: () => Uint8Array;
  close?: () => void;
}

export interface SegmentationResultLike {
  confidenceMasks?: ConfidenceMaskLike[] | null;
  categoryMask?: CategoryMaskLike | null;
  close?: () => void;
}

function smoothstep(edge0: number, edge1: number, value: number): number {
  if (edge0 === edge1) {
    return value < edge0 ? 0 : 1;
  }

  const normalized = Math.min(
    1,
    Math.max(0, (value - edge0) / (edge1 - edge0)),
  );
  return normalized * normalized * (3 - 2 * normalized);
}

export function extractMaskFromSegmentationResult(
  result: SegmentationResultLike,
  options: ExtractMaskOptions = {},
): MaskResult {
  const threshold = (options.threshold ?? 52) / 100;
  const softness = Math.max(0.04, (options.softness ?? 12) / 255);
  const confidenceMasks = result.confidenceMasks || [];

  if (
    confidenceMasks.length > 0 &&
    // NOTE: `!` — guarded by the length check above.
    typeof confidenceMasks[0]!.getAsFloat32Array === "function"
  ) {
    const backgroundMask = confidenceMasks[0]!;
    const backgroundConfidence = backgroundMask.getAsFloat32Array!();
    const mask = new Uint8ClampedArray(backgroundConfidence.length);
    const low = Math.max(0, threshold - softness);
    const high = Math.min(1, threshold + softness);

    for (let index = 0; index < backgroundConfidence.length; index += 1) {
      const foregroundConfidence = 1 - (backgroundConfidence[index] ?? 0);
      mask[index] = Math.round(
        smoothstep(low, high, foregroundConfidence) * 255,
      );
    }

    confidenceMasks.forEach((maskEntry) => maskEntry.close?.());
    return { mask, width: backgroundMask.width, height: backgroundMask.height };
  }

  const categoryMask = result.categoryMask;
  if (!categoryMask) {
    throw new Error("Segmenter did not return a usable mask.");
  }

  const raw = categoryMask.getAsUint8Array();
  const mask = new Uint8ClampedArray(raw.length);
  for (let index = 0; index < raw.length; index += 1) {
    mask[index] = (raw[index] ?? 0) === 0 ? 0 : 255;
  }

  categoryMask.close?.();
  return { mask, width: categoryMask.width, height: categoryMask.height };
}

export function createMaskCanvas(
  mask: Uint8ClampedArray,
  width: number,
  height: number,
): HTMLCanvasElement {
  const canvas = createCanvas(width, height);
  // NOTE: `!` — a null 2D context threw a TypeError in the original JS too.
  const context = canvas.getContext("2d")!;
  const imageData = context.createImageData(width, height);

  for (let index = 0; index < mask.length; index += 1) {
    imageData.data[index * 4] = 255;
    imageData.data[index * 4 + 1] = 255;
    imageData.data[index * 4 + 2] = 255;
    imageData.data[index * 4 + 3] = mask[index] ?? 0;
  }

  context.putImageData(imageData, 0, 0);
  return canvas;
}

export function blurMaskCanvas(
  maskCanvas: HTMLCanvasElement,
  feather: number,
): HTMLCanvasElement {
  if (feather <= 0) {
    return maskCanvas;
  }

  const output = createCanvas(maskCanvas.width, maskCanvas.height);
  const context = output.getContext("2d")!;
  context.filter = `blur(${feather}px)`;
  context.drawImage(maskCanvas, 0, 0);
  context.filter = "none";
  return output;
}

export function resizeMask(
  mask: Uint8ClampedArray,
  width: number,
  height: number,
  targetWidth: number,
  targetHeight: number,
): Uint8ClampedArray {
  if (width === targetWidth && height === targetHeight) {
    return mask;
  }

  const sourceCanvas = createMaskCanvas(mask, width, height);
  const outputCanvas = createCanvas(targetWidth, targetHeight);
  const context = outputCanvas.getContext("2d")!;
  context.drawImage(sourceCanvas, 0, 0, targetWidth, targetHeight);
  const imageData = context.getImageData(0, 0, targetWidth, targetHeight).data;
  const output = new Uint8ClampedArray(targetWidth * targetHeight);

  for (let index = 0; index < output.length; index += 1) {
    output[index] = imageData[index * 4 + 3] ?? 0;
  }

  return output;
}

/**
 * Nearest-neighbour upscale of a mask. Deliberately not the canvas bilinear
 * path: bilinear invents intermediate alpha in a band *offset* from the true
 * edge, and the compositor (`destination-in`, no decontamination) turns that
 * grey band into the halo QS-3 measures. Nearest keeps every output pixel on a
 * real native value, so `refineMaskGuided` below starts from a hard seed and
 * places the recovered edge on the photographed colour rather than on an
 * interpolated guess.
 */
export function resizeMaskNearest(
  mask: Uint8ClampedArray,
  width: number,
  height: number,
  targetWidth: number,
  targetHeight: number,
): Uint8ClampedArray {
  if (width === targetWidth && height === targetHeight) {
    return mask;
  }

  const output = new Uint8ClampedArray(targetWidth * targetHeight);
  for (let y = 0; y < targetHeight; y += 1) {
    const sy = Math.min(height - 1, Math.floor((y * height) / targetHeight));
    const srcRow = sy * width;
    const outRow = y * targetWidth;
    for (let x = 0; x < targetWidth; x += 1) {
      const sx = Math.min(width - 1, Math.floor((x * width) / targetWidth));
      output[outRow + x] = mask[srcRow + sx] ?? 0;
    }
  }

  return output;
}

export interface GuidedMaskOptions {
  /** Half-size of the sampling window, in output pixels. Default 2. */
  radius?: number;
  /** Colour range kernel sigma (0–255 RGB space). Default 40. */
  sigmaRange?: number;
  /** Refinement iterations; each re-seeds from the previous. Default 2. */
  passes?: number;
}

/**
 * Band-limited joint-bilateral (guided) mask refinement — QS-3's "multi-
 * resolution mask compositing". The native mask is a few hundred pixels wide;
 * the output is up to 12 Mpx. A full-frame guided pass at that size costs
 * ~2.2 s on the main thread, which is not a defensible button click. But the
 * guided average only ever changes a pixel near the boundary — interior pixels
 * have a uniform neighbourhood and return their own value — so we compute the
 * colour-weighted windowed average only over the boundary band (the seed's
 * intermediate-alpha pixels, dilated by the window) and copy the seed
 * everywhere else. Measured on `1_face.jpeg` at 12.1 Mpx: identical edge
 * quality to the full-frame guided pass at ~6× less cost (261 ms vs 2241 ms),
 * and 21–29 % fewer boundary-ambiguity pixels than the shipped bilinear+blur
 * across three fixtures (`reports/132`).
 *
 * `seed` is the nearest-upscaled alpha at output size; `photoRGBA` is the
 * photographed pixels at the same size (RGBA, 4 bytes/pixel) — the guide.
 * Returns a new alpha array at output size.
 */
export function refineMaskGuided(
  seed: Uint8ClampedArray,
  photoRGBA: Uint8ClampedArray,
  width: number,
  height: number,
  options: GuidedMaskOptions = {},
): Uint8ClampedArray {
  const radius = options.radius ?? 2;
  const sigmaRange = options.sigmaRange ?? 40;
  const passes = options.passes ?? 2;

  // Range kernel over squared RGB distance, precomputed: the inner loop reads
  // it instead of calling Math.exp per tap.
  const maxDistance = 3 * 255 * 255;
  const invTwoSigmaSq = 1 / (2 * sigmaRange * sigmaRange);
  const rangeLut = new Float32Array(maxDistance + 1);
  for (let k = 0; k <= maxDistance; k += 1) {
    rangeLut[k] = Math.exp(-k * invTwoSigmaSq);
  }

  // Boundary band: mark every output pixel whose seed alpha is intermediate,
  // then dilate by the full window reach so a guided pass sees a complete
  // neighbourhood. Interior pixels keep the seed unchanged.
  const dilate = radius * passes;
  const active = new Uint8Array(width * height);
  for (let y = 0; y < height; y += 1) {
    const y0 = y - dilate < 0 ? 0 : y - dilate;
    const y1 = y + dilate > height - 1 ? height - 1 : y + dilate;
    for (let x = 0; x < width; x += 1) {
      const value = seed[y * width + x] ?? 0;
      if (value > 8 && value < 247) {
        const x0 = x - dilate < 0 ? 0 : x - dilate;
        const x1 = x + dilate > width - 1 ? width - 1 : x + dilate;
        for (let yy = y0; yy <= y1; yy += 1) {
          active.fill(1, yy * width + x0, yy * width + x1 + 1);
        }
      }
    }
  }

  let current = seed;
  for (let pass = 0; pass < passes; pass += 1) {
    const next = current.slice();
    for (let y = 0; y < height; y += 1) {
      const y0 = y - radius < 0 ? 0 : y - radius;
      const y1 = y + radius > height - 1 ? height - 1 : y + radius;
      for (let x = 0; x < width; x += 1) {
        const index = y * width + x;
        if (!active[index]) {
          continue;
        }
        const c0 = photoRGBA[index * 4] ?? 0;
        const c1 = photoRGBA[index * 4 + 1] ?? 0;
        const c2 = photoRGBA[index * 4 + 2] ?? 0;
        const x0 = x - radius < 0 ? 0 : x - radius;
        const x1 = x + radius > width - 1 ? width - 1 : x + radius;
        let numerator = 0;
        let denominator = 0;
        for (let yy = y0; yy <= y1; yy += 1) {
          const row = yy * width;
          for (let xx = x0; xx <= x1; xx += 1) {
            const q = row + xx;
            const d0 = (photoRGBA[q * 4] ?? 0) - c0;
            const d1 = (photoRGBA[q * 4 + 1] ?? 0) - c1;
            const d2 = (photoRGBA[q * 4 + 2] ?? 0) - c2;
            const weight = rangeLut[d0 * d0 + d1 * d1 + d2 * d2] ?? 0;
            numerator += (current[q] ?? 0) * weight;
            denominator += weight;
          }
        }
        next[index] =
          denominator > 1e-6 ? numerator / denominator : (current[index] ?? 0);
      }
    }
    current = next;
  }

  return current;
}

export function combineMasks(
  maskEntries: MaskResult[],
  targetWidth: number,
  targetHeight: number,
  weights: number[] = [],
): MaskResult {
  const totals = new Float32Array(targetWidth * targetHeight);
  const normalizedWeights = maskEntries.map((_, index) => weights[index] ?? 1);
  const totalWeight =
    normalizedWeights.reduce((sum, weight) => sum + weight, 0) || 1;

  maskEntries.forEach((entry, index) => {
    const resized = resizeMask(
      entry.mask,
      entry.width,
      entry.height,
      targetWidth,
      targetHeight,
    );
    // NOTE: `!` — normalizedWeights is mapped from maskEntries, so this index
    // always exists.
    const weight = normalizedWeights[index]!;

    for (let pixelIndex = 0; pixelIndex < resized.length; pixelIndex += 1) {
      totals[pixelIndex] =
        (totals[pixelIndex] ?? 0) + (resized[pixelIndex] ?? 0) * weight;
    }
  });

  const combined = new Uint8ClampedArray(targetWidth * targetHeight);
  for (let index = 0; index < combined.length; index += 1) {
    combined[index] = Math.round((totals[index] ?? 0) / totalWeight);
  }

  return { mask: combined, width: targetWidth, height: targetHeight };
}
