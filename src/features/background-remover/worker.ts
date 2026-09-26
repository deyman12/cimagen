/**
 * Background-removal worker (formerly worker.js; algorithm kept verbatim).
 * Runs as a dedicated module worker. The request envelope comes from
 * src/shared/workers/protocol.ts (`BackgroundRemovalRequest`, with the generic
 * `payload: unknown`); the per-task payload shapes below are feature-local
 * types because protocol.ts deliberately keeps the wire layer generic.
 */
import type {
  BackgroundRemovalRequest,
  WorkerErrorEnvelope,
  WorkerRequestId,
} from "../../shared/workers/protocol.js";

/** RGB triple as a fixed 3-element array (border-sampling accumulator). */
type RgbTriple = [number, number, number];

/** Mask result returned to the client inside the success envelope. */
type MaskResult = {
  mask: number[];
  width: number;
  height: number;
};

/** Wire response: the protocol union narrowed to the concrete result shape. */
type BackgroundRemovalWorkerResponse =
  | { id: WorkerRequestId; result: MaskResult }
  | WorkerErrorEnvelope;

/**
 * Payload of "segment-heuristic". Clients send `Array.from(imageData.data)`;
 * `Uint8ClampedArray` is accepted as well (both feed `Uint8ClampedArray.from`).
 */
type SegmentHeuristicPayload = {
  imageData: number[] | Uint8ClampedArray;
  width: number;
  height: number;
  threshold?: number;
  edgeTolerance?: number;
  feather?: number;
};

/** Payload of "refine-mask" (heuristic fields plus the base mask). */
type RefineMaskPayload = SegmentHeuristicPayload & {
  baseMask: number[] | Uint8ClampedArray;
  aggressiveness?: number;
};

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function distance(left: RgbTriple, right: RgbTriple): number {
  return Math.sqrt(
    (left[0] - right[0]) ** 2 +
      (left[1] - right[1]) ** 2 +
      (left[2] - right[2]) ** 2,
  );
}

function averageColors(colors: RgbTriple[]): RgbTriple {
  const totals = colors.reduce<[number, number, number]>(
    (accumulator, color) => {
      accumulator[0] += color[0];
      accumulator[1] += color[1];
      accumulator[2] += color[2];
      return accumulator;
    },
    [0, 0, 0],
  );
  // NOTE (typing): `map` widens to `number[]`; the assertion is exact because
  // the seed above has exactly three elements. Emitted JS is unchanged.
  return totals.map((value) => value / Math.max(colors.length, 1)) as RgbTriple;
}

function getPixel(
  imageData: Uint8ClampedArray,
  width: number,
  x: number,
  y: number,
): RgbTriple {
  const index = (y * width + x) * 4;
  // NOTE: every caller passes in-bounds `x`/`y` (border loops or clamped
  // reads), so the `!` only silences noUncheckedIndexedAccess; a `?? 0`
  // fallback would change behavior (out-of-range reads were NaN, not 0).
  return [imageData[index]!, imageData[index + 1]!, imageData[index + 2]!];
}

function sampleBorderColors(
  imageData: Uint8ClampedArray,
  width: number,
  height: number,
): RgbTriple {
  const colors: RgbTriple[] = [];
  const stride = Math.max(1, Math.round(Math.min(width, height) / 28));

  for (let x = 0; x < width; x += stride) {
    colors.push(getPixel(imageData, width, x, 0));
    colors.push(getPixel(imageData, width, x, height - 1));
  }

  for (let y = 0; y < height; y += stride) {
    colors.push(getPixel(imageData, width, 0, y));
    colors.push(getPixel(imageData, width, width - 1, y));
  }

  return averageColors(colors);
}

function createHeuristicMask(
  imageData: Uint8ClampedArray,
  width: number,
  height: number,
  threshold: number,
  edgeTolerance: number,
): Uint8ClampedArray {
  const backgroundColor = sampleBorderColors(imageData, width, height);
  const visited = new Uint8Array(width * height);
  const queue = new Uint32Array(width * height);
  let queueStart = 0;
  let queueEnd = 0;

  const push = (x: number, y: number): void => {
    if (x < 0 || x >= width || y < 0 || y >= height) return;
    const index = y * width + x;
    if (visited[index]) return;
    visited[index] = 1;
    queue[queueEnd] = index;
    queueEnd += 1;
  };

  for (let x = 0; x < width; x += 1) {
    push(x, 0);
    push(x, height - 1);
  }

  for (let y = 0; y < height; y += 1) {
    push(0, y);
    push(width - 1, y);
  }

  while (queueStart < queueEnd) {
    // NOTE: the loop invariant `queueStart < queueEnd` keeps this read
    // in-bounds; `!` is type-only.
    const index = queue[queueStart]!;
    queueStart += 1;
    const x = index % width;
    const y = Math.floor(index / width);
    const pixel = getPixel(imageData, width, x, y);
    const centerBias = Math.abs(x / width - 0.5) + Math.abs(y / height - 0.5);
    const localThreshold = threshold + centerBias * edgeTolerance;

    if (distance(pixel, backgroundColor) > localThreshold) {
      continue;
    }

    push(x + 1, y);
    push(x - 1, y);
    push(x, y + 1);
    push(x, y - 1);
  }

  const mask = new Uint8ClampedArray(width * height);
  for (let index = 0; index < mask.length; index += 1) {
    mask[index] = visited[index] ? 0 : 255;
  }
  return mask;
}

function getNeighborAlpha(
  mask: Uint8ClampedArray,
  width: number,
  height: number,
  x: number,
  y: number,
): number {
  const sampleX = clamp(x, 0, width - 1);
  const sampleY = clamp(y, 0, height - 1);
  // NOTE: `sampleX`/`sampleY` are clamped in-bounds above; `!` is type-only.
  return mask[sampleY * width + sampleX]! / 255;
}

function computeEdgeStrength(
  imageData: Uint8ClampedArray,
  width: number,
  height: number,
  x: number,
  y: number,
): number {
  const pixel = getPixel(imageData, width, x, y);
  const right = getPixel(imageData, width, clamp(x + 1, 0, width - 1), y);
  const bottom = getPixel(imageData, width, x, clamp(y + 1, 0, height - 1));
  const dx = distance(pixel, right);
  const dy = distance(pixel, bottom);
  return clamp((dx + dy) / 130, 0, 1);
}

function refineMask(
  imageData: Uint8ClampedArray,
  width: number,
  height: number,
  baseMask: Uint8ClampedArray,
  threshold: number,
  edgeTolerance: number,
  aggressiveness: number,
): Uint8ClampedArray {
  const backgroundColor = sampleBorderColors(imageData, width, height);
  const refined = new Uint8ClampedArray(width * height);
  const thresholdScale = Math.max(20, threshold + edgeTolerance * 0.8);

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const index = y * width + x;
      const pixel = getPixel(imageData, width, x, y);
      // NOTE: `index` is below `width * height`, i.e. the exact size of
      // `baseMask`; `!` is type-only.
      const baseAlpha = baseMask[index]! / 255;
      const edgeStrength = computeEdgeStrength(imageData, width, height, x, y);
      const colorDistance = distance(pixel, backgroundColor);
      const colorScore = clamp(
        (colorDistance - thresholdScale * 0.18) / (thresholdScale * 0.92),
        0,
        1,
      );
      const neighborAverage =
        (getNeighborAlpha(baseMask, width, height, x + 1, y) +
          getNeighborAlpha(baseMask, width, height, x - 1, y) +
          getNeighborAlpha(baseMask, width, height, x, y + 1) +
          getNeighborAlpha(baseMask, width, height, x, y - 1)) /
        4;
      const boundaryBoost = Math.abs(baseAlpha - neighborAverage);
      const uncertainty = 1 - Math.abs(baseAlpha * 2 - 1);
      const refineInfluence = clamp(
        uncertainty * 0.72 +
          boundaryBoost * (0.85 + aggressiveness * 0.15) +
          edgeStrength * (0.18 + aggressiveness * 0.12),
        0,
        1,
      );
      const detailTarget = clamp(
        colorScore * (0.7 + aggressiveness * 0.05) +
          edgeStrength * (0.18 + aggressiveness * 0.07) +
          boundaryBoost * (0.12 + aggressiveness * 0.08),
        0,
        1,
      );

      let blended =
        baseAlpha * (1 - refineInfluence * 0.52) +
        detailTarget * (refineInfluence * 0.52);

      if (baseAlpha <= 0.08 && colorScore <= 0.6 && boundaryBoost <= 0.22) {
        blended = 0;
      } else if (
        baseAlpha <= 0.16 &&
        colorScore <= 0.5 &&
        edgeStrength <= 0.22 &&
        boundaryBoost <= 0.18
      ) {
        blended = Math.min(blended, 0.08);
      }

      if (baseAlpha > 0.96 && detailTarget > 0.45) {
        blended = 1;
      } else if (baseAlpha < 0.05 && detailTarget < 0.24) {
        blended = 0;
      }

      refined[index] = Math.round(clamp(blended, 0, 1) * 255);
    }
  }

  return refined;
}

function featherMask(
  mask: Uint8ClampedArray,
  width: number,
  height: number,
  feather: number,
): Uint8ClampedArray {
  if (feather <= 0) return mask;

  const radius = Math.max(1, Math.round(feather / 4));
  const output = new Uint8ClampedArray(mask.length);

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      let sum = 0;
      let total = 0;

      for (let offsetY = -radius; offsetY <= radius; offsetY += 1) {
        for (let offsetX = -radius; offsetX <= radius; offsetX += 1) {
          const sampleX = clamp(x + offsetX, 0, width - 1);
          const sampleY = clamp(y + offsetY, 0, height - 1);
          // NOTE: clamped coordinates keep this read in-bounds; `!` is type-only.
          sum += mask[sampleY * width + sampleX]!;
          total += 1;
        }
      }

      output[y * width + x] = sum / total;
    }
  }

  return output;
}

function handleSegmentHeuristic(
  payload: SegmentHeuristicPayload,
): MaskResult {
  const imageData = Uint8ClampedArray.from(payload.imageData);
  const mask = featherMask(
    createHeuristicMask(
      imageData,
      payload.width,
      payload.height,
      payload.threshold || 52,
      payload.edgeTolerance || 42,
    ),
    payload.width,
    payload.height,
    payload.feather || 12,
  );

  return {
    mask: Array.from(mask),
    width: payload.width,
    height: payload.height,
  };
}

function handleRefineMask(payload: RefineMaskPayload): MaskResult {
  const imageData = Uint8ClampedArray.from(payload.imageData);
  const baseMask = Uint8ClampedArray.from(payload.baseMask);
  const refined = refineMask(
    imageData,
    payload.width,
    payload.height,
    baseMask,
    payload.threshold || 52,
    payload.edgeTolerance || 42,
    payload.aggressiveness || 0.55,
  );
  const feathered = featherMask(
    refined,
    payload.width,
    payload.height,
    Math.max(0, (payload.feather || 12) / 2),
  );

  return {
    mask: Array.from(feathered),
    width: payload.width,
    height: payload.height,
  };
}

// NOTE (typing): this file runs as a dedicated module worker, where the runtime
// global is DedicatedWorkerGlobalScope. The project compiles against the DOM
// lib only (whose `self.postMessage` would require a targetOrigin argument), so
// `self` is aliased through a minimal structural worker-scope type. This is a
// compile-time-only cast; the emitted `onmessage`/`postMessage` calls are
// identical to the previous worker.js.
const ctx = self as unknown as {
  onmessage: ((event: MessageEvent<BackgroundRemovalRequest>) => void) | null;
  postMessage(message: BackgroundRemovalWorkerResponse): void;
};

ctx.onmessage = (event) => {
  const { id, task, payload } = event.data;

  try {
    let result: MaskResult;

    if (task === "segment-heuristic") {
      // NOTE (typing): protocol.ts keeps `payload: unknown` (generic wire
      // layer); these per-task casts mirror the feature-local payload types
      // above, which match the client call sites (removalPipeline/modelLoader).
      result = handleSegmentHeuristic(payload as SegmentHeuristicPayload);
    } else if (task === "refine-mask") {
      result = handleRefineMask(payload as RefineMaskPayload);
    } else {
      throw new Error("Unsupported background removal worker task.");
    }

    ctx.postMessage({ id, result });
  } catch (error) {
    ctx.postMessage({
      id,
      error:
        error instanceof Error ? error.message : "Background removal failed",
    });
  }
};
