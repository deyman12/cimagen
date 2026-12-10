/**
 * Per-pixel comparison of two same-sized images.
 *
 * The hook scales the second image onto the first image's dimensions before
 * the pixels reach this module, so the comparison itself is a straight walk
 * over two `ImageData` buffers of identical shape; a size mismatch here is a
 * caller bug and throws rather than silently comparing a cropped overlap.
 *
 * A pixel counts as changed when its largest single-channel difference is
 * strictly greater than the threshold, so a threshold of 0 still ignores
 * pixels that are exactly equal, and 255 ignores everything. The
 * visualization keeps the first image, dimmed, and paints every changed
 * pixel in one flat highlight colour, so the exported PNG reads the same way
 * the statistics do.
 */

/** Highlight colour painted over changed pixels in the visualization. */
export const DIFF_HIGHLIGHT = { r: 255, g: 0, b: 64 } as const;

/** How much of an unchanged pixel survives in the visualization (0–1). */
export const DIFF_DIM_FACTOR = 0.35;

/** Threshold the settings card opens on: small enough to catch a recoloured
 * block, large enough to ignore single-step compression noise. */
export const DEFAULT_DIFF_THRESHOLD = 16;

export interface DiffBoundingBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface DiffStats {
  changedPixels: number;
  totalPixels: number;
  /** Share of pixels that changed, as a percentage rounded to 2 decimals. */
  changedPercent: number;
  /** Mean over all pixels of the per-pixel mean channel difference (0–255),
   * rounded to 2 decimals. Unchanged pixels pull the mean toward 0. */
  meanAbsoluteDifference: number;
  /** Smallest rectangle covering every changed pixel; null when none did. */
  boundingBox: DiffBoundingBox | null;
}

export interface DiffResult {
  imageData: ImageData;
  stats: DiffStats;
}

const round2 = (value: number): number => Math.round(value * 100) / 100;

export function computeDiff(
  before: ImageData,
  after: ImageData,
  threshold: number,
): DiffResult {
  if (before.width !== after.width || before.height !== after.height) {
    throw new Error(
      `Cannot compare images of different sizes (${before.width}x${before.height} vs ${after.width}x${after.height}).`,
    );
  }

  const { width, height } = before;
  const totalPixels = width * height;
  const beforeData = before.data;
  const afterData = after.data;
  const out = new ImageData(width, height);
  const outData = out.data;

  let changedPixels = 0;
  let differenceSum = 0;
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;

  for (let index = 0; index < beforeData.length; index += 4) {
    const dr = Math.abs((beforeData[index] ?? 0) - (afterData[index] ?? 0));
    const dg = Math.abs(
      (beforeData[index + 1] ?? 0) - (afterData[index + 1] ?? 0),
    );
    const db = Math.abs(
      (beforeData[index + 2] ?? 0) - (afterData[index + 2] ?? 0),
    );
    differenceSum += (dr + dg + db) / 3;

    if (Math.max(dr, dg, db) > threshold) {
      changedPixels += 1;
      const pixel = index / 4;
      const x = pixel % width;
      const y = Math.floor(pixel / width);
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
      outData[index] = DIFF_HIGHLIGHT.r;
      outData[index + 1] = DIFF_HIGHLIGHT.g;
      outData[index + 2] = DIFF_HIGHLIGHT.b;
    } else {
      outData[index] = Math.round((beforeData[index] ?? 0) * DIFF_DIM_FACTOR);
      outData[index + 1] = Math.round(
        (beforeData[index + 1] ?? 0) * DIFF_DIM_FACTOR,
      );
      outData[index + 2] = Math.round(
        (beforeData[index + 2] ?? 0) * DIFF_DIM_FACTOR,
      );
    }
    outData[index + 3] = 255;
  }

  return {
    imageData: out,
    stats: {
      changedPixels,
      totalPixels,
      changedPercent:
        totalPixels === 0 ? 0 : round2((changedPixels / totalPixels) * 100),
      meanAbsoluteDifference:
        totalPixels === 0 ? 0 : round2(differenceSum / totalPixels),
      boundingBox:
        changedPixels === 0
          ? null
          : {
              x: minX,
              y: minY,
              width: maxX - minX + 1,
              height: maxY - minY + 1,
            },
    },
  };
}
