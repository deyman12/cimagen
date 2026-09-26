import { sourceToCanvas } from "../../../shared/lib/canvasUtils.js";
import type { ImageSource } from "../../../shared/lib/canvasUtils.js";
import type { PaletteInputPixel } from "../../../shared/workers/protocol.js";

/**
 * A sampled pixel: the worker request shape (`r/g/b`) plus the spatial fields the
 * overlay mapper and JSON export consume. Only `r/g/b` cross the worker boundary.
 */
export type SampledPixel = PaletteInputPixel & {
  a: number;
  x: number;
  y: number;
  nx: number;
  ny: number;
};

export type SampledPixelsResult = {
  width: number;
  height: number;
  pixels: SampledPixel[];
};

/**
 * Pixel reads below address `dataIndex = pixelIndex * 4` with `pixelIndex <
 * totalPixels` (and step keeps it a whole-pixel stride), so every `dataIndex + k`
 * is strictly inside the buffer. The `?? 0` fallbacks satisfy
 * noUncheckedIndexedAccess; they are unreachable in practice for a valid canvas.
 */
export async function sampleImagePixels(
  source: ImageSource,
  maxSamples = 8000,
): Promise<SampledPixelsResult> {
  const canvas = await sourceToCanvas(source);
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) {
    // NOTE (behavior freeze): original let ctx.getImageData throw a TypeError on a
    // null context; now throws an explicit Error instead. Upstream already catches
    // and surfaces it, so UX is unchanged.
    throw new Error("Failed to get a 2D canvas context.");
  }
  const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const pixels: SampledPixel[] = [];
  const totalPixels = canvas.width * canvas.height;
  const step = Math.max(1, Math.floor(totalPixels / maxSamples));

  for (let pixelIndex = 0; pixelIndex < totalPixels; pixelIndex += step) {
    const dataIndex = pixelIndex * 4;
    const alpha = imageData.data[dataIndex + 3] ?? 0;
    if (alpha === 0) {
      continue;
    }

    const x = pixelIndex % canvas.width;
    const y = Math.floor(pixelIndex / canvas.width);

    pixels.push({
      r: imageData.data[dataIndex] ?? 0,
      g: imageData.data[dataIndex + 1] ?? 0,
      b: imageData.data[dataIndex + 2] ?? 0,
      a: alpha,
      x,
      y,
      nx: x / canvas.width,
      ny: y / canvas.height,
    });
  }

  return {
    width: canvas.width,
    height: canvas.height,
    pixels,
  };
}

export function createPaletteWorker(): Worker {
  // Vite requires the literal `new URL("./rel", import.meta.url)` form for worker
  // bundling; this factory must stay in a module that ships `../worker.ts`
  // (Vite compiles the TS worker entry at build time).
  return new Worker(new URL("../worker.ts", import.meta.url), {
    type: "module",
  });
}
