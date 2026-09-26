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
