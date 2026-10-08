/**
 * Face-blur runtime loader (formerly src/utils/face-blur/modelLoader.js).
 * Builds a per-strategy detector (browser FaceDetector / MediaPipe BlazeFace
 * tile scan / hybrid) and caches it by model id.
 *
 * Minimal local interfaces stand in for the browser and MediaPipe detector
 * results; the ambient `FaceDetectorLike` / `DetectedFace` declarations under
 * src/types are reused where they match. No `any`.
 */
import {
  getMediaPipeModelPath,
  loadVisionTasks,
} from "../../../shared/lib/mediapipeVision.js";
import {
  getDefaultFaceBlurModel,
  getFaceBlurModelById,
  type FaceBlurModel,
} from "./modelRegistry.js";
import {
  clamp,
  cropCanvas,
  mapTileDetection,
  mergeFaceDetections,
  planTiles,
  type FaceDetection,
} from "./faceBlurHelpers.js";
import { capabilityForUrl } from "../../../shared/model/modelAssets.js";
import {
  evictRejectedLoad,
  requireModels,
} from "../../../shared/model/modelGate.js";

/** Options accepted by a runtime `detect()` call. */
export interface FaceDetectOptions {
  /** Minimum detection score to keep (cut-off — higher is stricter). */
  minFaceConfidence?: number;
  maxDetectedFaces?: number;
}

/** A model descriptor plus its resolved backend and detect entry point. */
export interface FaceBlurRuntime extends FaceBlurModel {
  backend: string;
  detect: (
    canvas: HTMLCanvasElement,
    options?: FaceDetectOptions,
  ) => Promise<FaceDetection[]>;
}

/** Structural subset of a MediaPipe tasks-vision face detection. */
interface MediaPipeDetection {
  boundingBox: {
    originX: number;
    originY: number;
    width: number;
    height: number;
  };
  categories?: Array<{ score?: number }>;
}

let cachedBrowserDetector: Promise<FaceDetectorLike> | null = null;
const mediaPipeCache = new Map<
  string,
  Promise<Awaited<ReturnType<typeof createMediaPipeDetector>>>
>();

/** The one MediaPipe asset every face strategy shares. */
const FACE_MODEL_ASSET_PATH = "models/mediapipe/face/blaze_face_short_range.tflite";

function normalizeBrowserDetections(
  detections: readonly DetectedFace[],
  width: number,
  height: number,
): FaceDetection[] {
  return detections.map((detection, index) => ({
    id: `browser-face-${index}`,
    x: detection.boundingBox.x / width,
    y: detection.boundingBox.y / height,
    width: detection.boundingBox.width / width,
    height: detection.boundingBox.height / height,
    score: 1,
  }));
}

function normalizeMediaPipeDetections(
  detections: readonly MediaPipeDetection[],
  width: number,
  height: number,
): FaceDetection[] {
  return detections.map((detection, index) => ({
    id: `mediapipe-face-${index}`,
    x: detection.boundingBox.originX / width,
    y: detection.boundingBox.originY / height,
    width: detection.boundingBox.width / width,
    height: detection.boundingBox.height / height,
    score: detection.categories?.[0]?.score ?? 1,
  }));
}

async function getBrowserFaceDetector(): Promise<FaceDetectorLike> {
  if (typeof window === "undefined" || !("FaceDetector" in window)) {
    throw new Error("Browser FaceDetector is not supported here.");
  }

  if (!cachedBrowserDetector) {
    // NOTE: presence guaranteed by the `"FaceDetector" in window` guard above;
    // TS cannot narrow an ambient optional property via `in`.
    // Assigned to a variable first so `fastMode` (not in the ambient option type)
    // is not rejected as an excess property — this matches the original runtime args.
    const detectorOptions = { fastMode: true, maxDetectedFaces: 20 };
    cachedBrowserDetector = Promise.resolve(
      new window.FaceDetector!(detectorOptions),
    );
  }

  return cachedBrowserDetector;
}

async function createMediaPipeDetector(delegate: string) {
  const { FaceDetector, vision } = await loadVisionTasks();
  return FaceDetector.createFromOptions(vision, {
    baseOptions: {
      modelAssetPath: getMediaPipeModelPath(FACE_MODEL_ASSET_PATH),
      // NOTE: callers only ever pass "CPU"/"GPU" delegate names; the cast
      // encodes that invariant without changing runtime behavior.
      delegate: delegate as "CPU" | "GPU",
    },
    runningMode: "IMAGE",
    minDetectionConfidence: 0.2,
    minSuppressionThreshold: 0.2,
  });
}

async function getMediaPipeDetector(delegate: string) {
  if (!mediaPipeCache.has(delegate)) {
    const created = createMediaPipeDetector(delegate);
    mediaPipeCache.set(delegate, evictRejectedLoad(mediaPipeCache, delegate, created));
  }

  // NOTE: value guaranteed present by the set above (or a prior cache write).
  return mediaPipeCache.get(delegate)!;
}

async function createSinglePassRuntime(
  model: FaceBlurModel,
): Promise<FaceBlurRuntime> {
  // DEC-Q4-1: primed here, above the GPU/CPU fallback loop, so a Cancel ends
  // the attempt at once instead of being swallowed as a delegate failure and
  // retried with a second dialog.
  await requireModels([capabilityForUrl(FACE_MODEL_ASSET_PATH)]);

  const delegateOrder = ["GPU", "CPU"];
  let lastError: unknown = null;

  for (const delegate of delegateOrder) {
    try {
      const detector = await getMediaPipeDetector(delegate);
      return {
        ...model,
        backend: delegate.toLowerCase(),
        note: `${model.note} Running with ${delegate.toLowerCase()} backend.`,
        async detect(
          canvas: HTMLCanvasElement,
          options: FaceDetectOptions = {},
        ): Promise<FaceDetection[]> {
          const result = detector.detect(canvas);
          const threshold = clamp(
            (options.minFaceConfidence ?? 0) + (model.confidenceOffset || 0),
            0.08,
            0.95,
          );
          const normalized = normalizeMediaPipeDetections(
            // NOTE: MediaPipe types boundingBox optional; the original JS
            // dereferenced it unguarded, so the cast preserves that behavior.
            (result?.detections || []) as readonly MediaPipeDetection[],
            canvas.width,
            canvas.height,
          );
          return normalized.filter((face) => face.score >= threshold);
        },
      };
    } catch (error) {
      lastError = error;
    }
  }

  throw lastError || new Error(`Unable to initialize ${model.label}.`);
}

async function createBrowserRuntime(
  model: FaceBlurModel,
): Promise<FaceBlurRuntime> {
  const detector = await getBrowserFaceDetector();
  return {
    ...model,
    backend: "browser-facedetector",
    note: model.note,
    async detect(canvas: HTMLCanvasElement): Promise<FaceDetection[]> {
      const detections = await detector.detect(canvas);
      return normalizeBrowserDetections(
        detections,
        canvas.width,
        canvas.height,
      );
    },
  };
}

/**
 * The whole frame plus an N×N tile scan, merged.
 *
 * This replaces the old multi-scale strategy: re-scaling an input the model
 * letterboxes to a fixed ~128² tensor anyway only re-interpolates the same
 * pixels (investigation 01 §D–E E1 — scales 1.18–1.72 reproduced the scale-1
 * set at IoU 0.92–0.99). Cropping is the transform that actually changes what
 * the tensor sees, and it is what recovers small faces (§E3).
 *
 * The full-frame pass is never discarded: it is what keeps a large, obvious
 * face at its high whole-frame score instead of the reduced score a crop gives
 * it (3_faces: 0.91 whole-frame against 0.53 best-of-16-tiles).
 */
async function createTiledRuntime(
  model: FaceBlurModel,
): Promise<FaceBlurRuntime> {
  const baseRuntime = await createSinglePassRuntime(model);
  return {
    ...baseRuntime,
    note: model.note,
    async detect(
      canvas: HTMLCanvasElement,
      options: FaceDetectOptions = {},
    ): Promise<FaceDetection[]> {
      const allDetections: FaceDetection[] = [
        ...(await baseRuntime.detect(canvas, options)),
      ];

      for (const tile of planTiles(
        canvas.width,
        canvas.height,
        model.tileGrid,
        model.tileOverlap,
      )) {
        if (tile.x === 0 && tile.y === 0 && tile.width === canvas.width && tile.height === canvas.height) {
          continue; // the frame pass already covered it
        }
        const detections = await baseRuntime.detect(
          cropCanvas(canvas, tile),
          options,
        );
        allDetections.push(
          ...detections.map((detection) =>
            mapTileDetection(detection, tile, canvas.width, canvas.height),
          ),
        );
      }

      return mergeFaceDetections(
        allDetections,
        model.mergeOverlapThreshold || 0.34,
      ).slice(0, options.maxDetectedFaces || model.maxDetectedFaces || 20);
    },
  };
}

async function createHybridRuntime(
  model: FaceBlurModel,
): Promise<FaceBlurRuntime> {
  let browserRuntime: FaceBlurRuntime | null = null;
  try {
    browserRuntime = await createBrowserRuntime(model);
  } catch {
    browserRuntime = null;
  }

  const tiledRuntime = await createTiledRuntime(model);

  return {
    ...model,
    backend: browserRuntime
      ? `${browserRuntime.backend}+${tiledRuntime.backend}`
      : tiledRuntime.backend,
    note: browserRuntime
      ? model.note
      : `${model.note} Browser detector unavailable, using the local tile scan.`,
    async detect(
      canvas: HTMLCanvasElement,
      options: FaceDetectOptions = {},
    ): Promise<FaceDetection[]> {
      const detections = await tiledRuntime.detect(canvas, options);
      if (!browserRuntime) {
        return detections;
      }

      const browserDetections = await browserRuntime.detect(canvas, options);
      return mergeFaceDetections(
        [...detections, ...browserDetections],
        model.mergeOverlapThreshold || 0.34,
      ).slice(0, options.maxDetectedFaces || model.maxDetectedFaces || 20);
    },
  };
}

const runtimeCache = new Map<string, Promise<FaceBlurRuntime>>();

export async function loadFaceBlurModel(
  modelId: string | null | undefined,
): Promise<FaceBlurRuntime> {
  const model = getFaceBlurModelById(modelId) || getDefaultFaceBlurModel();

  if (!runtimeCache.has(model.id)) {
    const runtimePromise: Promise<FaceBlurRuntime> = (() => {
      if (model.strategy === "browser") {
        return createBrowserRuntime(model).catch(() =>
          createSinglePassRuntime({
            ...model,
            note: `${model.note} Browser detector unavailable, using local MediaPipe fallback.`,
          }),
        );
      }

      if (model.strategy === "mediapipe-tiled") {
        return createTiledRuntime(model);
      }

      if (model.strategy === "hybrid") {
        return createHybridRuntime(model);
      }

      throw new Error(`Unknown face blur strategy: ${model.strategy}`);
    })();

    runtimeCache.set(
      model.id,
      evictRejectedLoad(runtimeCache, model.id, runtimePromise),
    );
  }

  // NOTE: value guaranteed present by the set above (or a prior cache write).
  return runtimeCache.get(model.id)!;
}
