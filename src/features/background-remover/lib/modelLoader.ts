/**
 * Background-removal model loader (formerly utils/background-remover/
 * modelLoader.js — behavior unchanged, types added). MediaPipe surface is typed
 * with minimal local structural interfaces (no API redesign).
 */
import {
  getMediaPipeModelPath,
  loadVisionTasks,
} from "../../../shared/lib/mediapipeVision.js";
import {
  extractMaskFromSegmentationResult,
  type ExtractMaskOptions,
  type MaskResult,
  type SegmentationResultLike,
} from "./imageMaskUtils.js";
import {
  getBackgroundRemovalModelById,
  type BackgroundRemovalModelEntry,
} from "./modelRegistry.js";
import { runBackgroundRemovalWorker } from "./workerClient.js";
import { capabilityForUrl } from "../../../shared/model/modelAssets.js";
import {
  evictRejectedLoad,
  requireModels,
} from "../../../shared/model/modelGate.js";

export type PredictMaskOptions = ExtractMaskOptions & {
  edgeTolerance?: number;
  feather?: number;
};

/** Runtime view of a loaded model (registry entry + ready flag + predict). */
export interface BackgroundRemovalRuntime {
  id: string;
  label: string;
  tier: string;
  runtime: string;
  source: string;
  offline: boolean;
  recommendedFor: string;
  enabled: boolean;
  pipeline: string;
  preferredBackends: readonly string[];
  segmentationMaxDimension: number;
  backend: string;
  ready: boolean;
  note?: string;
  predictMask(
    inputCanvas: HTMLCanvasElement,
    options?: PredictMaskOptions,
  ): Promise<MaskResult>;
}

/** Structural view of ImageSegmenter used by this loader only. */
interface ImageSegmenterLike {
  segment(source: HTMLCanvasElement): SegmentationResultLike;
}

type SegmenterDelegate = "GPU" | "CPU";

/** Wire shape returned by the background-removal worker for mask tasks. */
type WorkerMaskPayload = {
  mask: number[];
  width: number;
  height: number;
};

const runtimeCache = new Map<string, Promise<BackgroundRemovalRuntime>>();
const segmenterCache = new Map<string, Promise<ImageSegmenterLike>>();

async function createSegmenter(
  assetPath: string | null,
  delegate: SegmenterDelegate,
): Promise<ImageSegmenterLike> {
  const { ImageSegmenter, vision } = await loadVisionTasks();
  // NOTE: `!` — only mediapipe registry entries reach this path and they all
  // ship a localAssetPath; the `null` arm exists for worker-only entries.
  return ImageSegmenter.createFromOptions(vision, {
    baseOptions: {
      modelAssetPath: getMediaPipeModelPath(assetPath!),
      delegate,
    },
    runningMode: "IMAGE",
    outputCategoryMask: true,
    outputConfidenceMasks: true,
  });
}

async function getOrCreateSegmenter(
  assetPath: string | null,
  delegate: SegmenterDelegate,
): Promise<ImageSegmenterLike> {
  const cacheKey = `${assetPath}:${delegate}`;
  if (!segmenterCache.has(cacheKey)) {
    segmenterCache.set(
      cacheKey,
      evictRejectedLoad(segmenterCache, cacheKey, createSegmenter(assetPath, delegate)),
    );
  }

  // NOTE: `!` — set immediately above when absent; Map.get cannot miss here.
  return segmenterCache.get(cacheKey)!;
}

async function createWorkerRuntime(
  model: BackgroundRemovalModelEntry,
): Promise<BackgroundRemovalRuntime> {
  return {
    ...model,
    backend: "worker",
    ready: true,
    note: model.note,
    async predictMask(
      inputCanvas: HTMLCanvasElement,
      options: PredictMaskOptions = {},
    ): Promise<MaskResult> {
      // NOTE: `!` — a null 2D context threw a TypeError in the original JS too.
      const context = inputCanvas.getContext("2d", {
        willReadFrequently: true,
      })!;
      const imageData = context.getImageData(
        0,
        0,
        inputCanvas.width,
        inputCanvas.height,
      );
      // Boundary cast: the wire layer returns `unknown`; this is the shape
      // documented by src/features/background-remover/worker.ts.
      const workerResult = (await runBackgroundRemovalWorker(
        "segment-heuristic",
        {
          imageData: Array.from(imageData.data),
          width: inputCanvas.width,
          height: inputCanvas.height,
          threshold: options.threshold,
          edgeTolerance: options.edgeTolerance,
          feather: options.feather,
        },
      )) as WorkerMaskPayload;

      return {
        mask: Uint8ClampedArray.from(workerResult.mask),
        width: workerResult.width,
        height: workerResult.height,
      };
    },
  };
}

async function createMediaPipeRuntime(
  model: BackgroundRemovalModelEntry,
): Promise<BackgroundRemovalRuntime> {
  if (!model.localAssetPath) {
    throw new Error(`${model.label} has no model asset to load.`);
  }
  // DEC-Q4-1: priming here — rather than in a mount effect — means the ~14 MB
  // MediaPipe set is only ever fetched after an explicit Download, and the
  // patched fetch refuses a path that skips this call.
  await requireModels([capabilityForUrl(model.localAssetPath)]);

  const delegateOrder = (model.preferredBackends || ["gpu", "cpu"]).map(
    (backend) => (backend === "gpu" ? ("GPU" as const) : ("CPU" as const)),
  );
  let lastError: unknown = null;

  for (const delegate of delegateOrder) {
    try {
      const segmenter = await getOrCreateSegmenter(
        model.localAssetPath,
        delegate,
      );
      return {
        ...model,
        backend: delegate.toLowerCase(),
        ready: true,
        note: `${model.note} Running with ${delegate.toLowerCase()} backend.`,
        async predictMask(
          inputCanvas: HTMLCanvasElement,
          options: PredictMaskOptions = {},
        ): Promise<MaskResult> {
          const result = segmenter.segment(inputCanvas);
          const extracted = extractMaskFromSegmentationResult(result, options);
          result.close?.();
          return extracted;
        },
      };
    } catch (error) {
      lastError = error;
    }
  }

  // NOTE: `||` (not `??`) — preserves the original falsy-lastError fallback.
  throw lastError || new Error(`Unable to initialize ${model.label}.`);
}

export async function loadBackgroundRemovalModel(
  modelId: string,
): Promise<BackgroundRemovalRuntime> {
  const model = getBackgroundRemovalModelById(modelId);
  if (!model) {
    throw new Error("Requested background removal model is not available.");
  }

  if (!runtimeCache.has(modelId)) {
    const runtimePromise =
      model.runtime === "worker-js"
        ? createWorkerRuntime(model)
        : createMediaPipeRuntime(model);
    runtimeCache.set(modelId, evictRejectedLoad(runtimeCache, modelId, runtimePromise));
  }

  // NOTE: `!` — populated immediately above when absent.
  return runtimeCache.get(modelId)!;
}
