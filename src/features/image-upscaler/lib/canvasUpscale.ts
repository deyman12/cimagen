// NOTE (typing): all pixel/array reads below use `?? 0`. The runtime loops are
// identical to the original JS; the guard only satisfies `noUncheckedIndexedAccess`
// — the accessed indices are always in range.
import { createCanvas } from "../../../shared/lib/canvasUtils.js";
import {
  clamp,
  progressiveUpscale,
  resizeCanvas,
} from "./imageUpscalerHelpers.js";
import type { ResizePassOptions } from "./upscalerTypes.js";

type PixelTransform = (imageData: ImageData) => ImageData;

export interface AdaptiveEnhanceOptions {
  detailAmount?: number;
  sharpenAmount?: number;
  preserveEdges?: boolean;
  noiseReduction?: number;
  radius?: number;
}

function boxBlurImageData(imageData: ImageData, radius: number): ImageData {
  if (radius <= 0) {
    return imageData;
  }

  const result = new Uint8ClampedArray(imageData.data.length);
  const { width, height, data } = imageData;

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const sums = [0, 0, 0, 0];
      let total = 0;

      for (let offsetY = -radius; offsetY <= radius; offsetY += 1) {
        for (let offsetX = -radius; offsetX <= radius; offsetX += 1) {
          const sampleX = clamp(x + offsetX, 0, width - 1);
          const sampleY = clamp(y + offsetY, 0, height - 1);
          const sampleIndex = (sampleY * width + sampleX) * 4;

          for (let channel = 0; channel < 4; channel += 1) {
            sums[channel] =
              (sums[channel] ?? 0) + (data[sampleIndex + channel] ?? 0);
          }
          total += 1;
        }
      }

      const targetIndex = (y * width + x) * 4;
      for (let channel = 0; channel < 4; channel += 1) {
        result[targetIndex + channel] = (sums[channel] ?? 0) / total;
      }
    }
  }

  return new ImageData(result, width, height);
}

function processCanvasPixels(
  canvas: HTMLCanvasElement,
  transform: PixelTransform,
): HTMLCanvasElement {
  const context = canvas.getContext("2d", { willReadFrequently: true })!;
  const imageData = context.getImageData(0, 0, canvas.width, canvas.height);
  const next = transform(imageData);
  context.putImageData(next, 0, 0);
  return canvas;
}

export function applyNoiseReduction(
  canvas: HTMLCanvasElement,
  amount = 0.08,
  radius = 1,
): HTMLCanvasElement {
  if (amount <= 0) {
    return canvas;
  }

  return processCanvasPixels(canvas, (imageData) => {
    const blurred = boxBlurImageData(imageData, radius);
    const nextData = new Uint8ClampedArray(imageData.data.length);

    for (let index = 0; index < imageData.data.length; index += 4) {
      for (let channel = 0; channel < 3; channel += 1) {
        nextData[index + channel] = clamp(
          (imageData.data[index + channel] ?? 0) * (1 - amount) +
            (blurred.data[index + channel] ?? 0) * amount,
          0,
          255,
        );
      }
      nextData[index + 3] = imageData.data[index + 3] ?? 0;
    }

    return new ImageData(nextData, imageData.width, imageData.height);
  });
}

export function applyAdaptiveEnhance(
  canvas: HTMLCanvasElement,
  options: AdaptiveEnhanceOptions = {},
): HTMLCanvasElement {
  const detailAmount = options.detailAmount || 0;
  const sharpenAmount = options.sharpenAmount || 0;
  const preserveEdges = options.preserveEdges ?? true;
  const noiseReduction = options.noiseReduction || 0;
  const radius = options.radius || 1;

  if (detailAmount <= 0 && sharpenAmount <= 0 && noiseReduction <= 0) {
    return canvas;
  }

  return processCanvasPixels(canvas, (imageData) => {
    const blurred = boxBlurImageData(imageData, radius);
    const nextData = new Uint8ClampedArray(imageData.data.length);

    for (let index = 0; index < imageData.data.length; index += 4) {
      const deltaRed =
        (imageData.data[index] ?? 0) - (blurred.data[index] ?? 0);
      const deltaGreen =
        (imageData.data[index + 1] ?? 0) - (blurred.data[index + 1] ?? 0);
      const deltaBlue =
        (imageData.data[index + 2] ?? 0) - (blurred.data[index + 2] ?? 0);
      const edgeStrength = clamp(
        (Math.abs(deltaRed) + Math.abs(deltaGreen) + Math.abs(deltaBlue)) / 180,
        0,
        1,
      );
      const sharpenMix = preserveEdges ? 0.35 + edgeStrength * 0.65 : 1;
      const denoiseMix =
        noiseReduction * (preserveEdges ? 1 - edgeStrength * 0.7 : 1);

      for (let channel = 0; channel < 3; channel += 1) {
        const original = imageData.data[index + channel] ?? 0;
        const blur = blurred.data[index + channel] ?? 0;
        const softened = original * (1 - denoiseMix) + blur * denoiseMix;
        const recovered =
          softened +
          (original - blur) *
            (sharpenAmount * sharpenMix + detailAmount * edgeStrength);
        nextData[index + channel] = clamp(recovered, 0, 255);
      }
      nextData[index + 3] = imageData.data[index + 3] ?? 0;
    }

    return new ImageData(nextData, imageData.width, imageData.height);
  });
}

export function applyColorFinish(
  canvas: HTMLCanvasElement,
  amount = 0,
): HTMLCanvasElement {
  if (amount <= 0) {
    return canvas;
  }

  return processCanvasPixels(canvas, (imageData) => {
    const nextData = new Uint8ClampedArray(imageData.data.length);

    for (let index = 0; index < imageData.data.length; index += 4) {
      const luminance =
        (imageData.data[index] ?? 0) * 0.299 +
        (imageData.data[index + 1] ?? 0) * 0.587 +
        (imageData.data[index + 2] ?? 0) * 0.114;

      for (let channel = 0; channel < 3; channel += 1) {
        nextData[index + channel] = clamp(
          luminance +
            ((imageData.data[index + channel] ?? 0) - luminance) * (1 + amount),
          0,
          255,
        );
      }
      nextData[index + 3] = imageData.data[index + 3] ?? 0;
    }

    return new ImageData(nextData, imageData.width, imageData.height);
  });
}

export function directUpscale(
  sourceCanvas: HTMLCanvasElement,
  scale: number,
  options: ResizePassOptions = {},
): HTMLCanvasElement {
  return resizeCanvas(
    sourceCanvas,
    sourceCanvas.width * scale,
    sourceCanvas.height * scale,
    {
      imageSmoothingEnabled: options.imageSmoothingEnabled ?? true,
      imageSmoothingQuality: options.imageSmoothingQuality || "high",
    },
  );
}

export function steppedUpscale(
  sourceCanvas: HTMLCanvasElement,
  scale: number,
  options: ResizePassOptions = {},
): HTMLCanvasElement {
  return progressiveUpscale(sourceCanvas, scale, {
    maxStep: options.maxStep || 2,
    imageSmoothingEnabled: options.imageSmoothingEnabled ?? true,
    imageSmoothingQuality: options.imageSmoothingQuality || "high",
  });
}

export function createPixelGuideCanvas(
  sourceCanvas: HTMLCanvasElement,
  scale: number,
): HTMLCanvasElement {
  const canvas = createCanvas(
    sourceCanvas.width * scale,
    sourceCanvas.height * scale,
  );
  const context = canvas.getContext("2d")!;
  context.imageSmoothingEnabled = false;
  context.drawImage(sourceCanvas, 0, 0, canvas.width, canvas.height);
  return canvas;
}
