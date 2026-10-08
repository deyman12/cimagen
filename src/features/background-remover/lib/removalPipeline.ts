/**
 * Background-removal pipeline (formerly utils/background-remover/
 * removalPipeline.js — behavior unchanged, types added).
 */
import {
  sourceToCanvas,
  type ImageSource,
} from "../../../shared/lib/canvasUtils.js";
import { composeBackgroundRemoval } from "./canvasCompositor.js";
import {
  blurMaskCanvas,
  combineMasks,
  createMaskCanvas,
  refineMaskGuided,
  resizeMask,
  resizeMaskNearest,
  type MaskResult,
} from "./imageMaskUtils.js";
import { fitCanvasToMaxDimensionDefaultSmoothing } from "./backgroundRemovalHelpers.js";
import {
  getBackgroundRemovalModelById,
  getDefaultBackgroundRemovalModel,
  type BackgroundRemovalModelEntry,
} from "./modelRegistry.js";
import {
  loadBackgroundRemovalModel,
  type BackgroundRemovalRuntime,
} from "./modelLoader.js";
import { runBackgroundRemovalWorker } from "./workerClient.js";
import type { BackgroundRemovalSettings } from "./backgroundRemovalConstants.js";

/** RemoveBackground options: settings fields become partial overrides. */
export type RemoveBackgroundOptions = Partial<BackgroundRemovalSettings> & {
  modelId?: string | null;
  backgroundImage?: HTMLImageElement | null;
  previewMaxDimension?: number;
  outputMaxDimension?: number;
  segmentationMaxDimension?: number;
};

/**
 * QB-2: `edgeTolerance` scales a **colour-distance** cut-off — in
 * `segment-heuristic` it widens how far a pixel may drift from the sampled
 * border colour before the flood fill stops, and in `refine-mask` it feeds the
 * same `colorScore` term. `deeplab-single` never measures colour distance: it
 * classifies each pixel and the extraction is a smoothstep over the background
 * class probability (`imageMaskUtils.extractMaskFromSegmentationResult`), whose
 * only two degrees of freedom — cut-off and ramp width — are already owned by
 * `threshold` and `feather`. `ExtractMaskOptions` has no `edgeTolerance` field
 * at all, so the value the old call site passed was simply never read.
 *
 * Measured, dragging the slider 10 → 120 on a live run:
 * - `deeplab-single`: 0 differing alpha pixels out of 2,799,616
 *   (investigation 02 §H5 — this is the only surface measurement of the dead
 *   path; QB-2 then hid the control, so it is no longer reachable there).
 * - `worker-only` and `deeplab-refine`: 549,893 and 556,024 differing pixels on
 *   the same close-up fixture (`reports/127`) — the control is live.
 *
 * So the control is hidden where it cannot act rather than left on screen
 * looking broken. Wiring it in was considered and rejected: any monotone effect
 * it could have on that ramp duplicates a control the user already has.
 */
export function consumesEdgeTolerance(
  model: Pick<BackgroundRemovalModelEntry, "pipeline">,
): boolean {
  return model.pipeline !== "deeplab-single";
}

/** What the preview/export panels read off removeBackground()'s result. */
export interface BackgroundRemovalPreview {
  canvas: HTMLCanvasElement;
  originalCanvas: HTMLCanvasElement;
  width: number;
  height: number;
  sourceWidth: number;
  sourceHeight: number;
  model: string;
  modelId: string;
  tier: string;
  backend: string;
  runtime: string;
  note: string | null | undefined;
  warning: string | null;
}

/** Wire shape returned by the worker's refine-mask task. */
type WorkerRefinePayload = {
  mask: number[];
  width: number;
  height: number;
};

async function refineMaskWithWorker(
  segmentationCanvas: HTMLCanvasElement,
  baseMaskResult: MaskResult,
  settings: RemoveBackgroundOptions,
  aggressiveness: number,
): Promise<MaskResult> {
  // NOTE: `!` — a null 2D context threw a TypeError in the original JS too.
  const context = segmentationCanvas.getContext("2d", {
    willReadFrequently: true,
  })!;
  const imageData = context.getImageData(
    0,
    0,
    segmentationCanvas.width,
    segmentationCanvas.height,
  );
  // Boundary cast: shape documented by src/features/background-remover/worker.ts.
  const result = (await runBackgroundRemovalWorker("refine-mask", {
    imageData: Array.from(imageData.data),
    width: segmentationCanvas.width,
    height: segmentationCanvas.height,
    baseMask: Array.from(baseMaskResult.mask),
    threshold: settings.threshold,
    edgeTolerance: settings.edgeTolerance,
    feather: settings.feather,
    aggressiveness,
  })) as WorkerRefinePayload;

  return {
    mask: Uint8ClampedArray.from(result.mask),
    width: result.width,
    height: result.height,
  };
}

async function runSinglePass(
  runtime: BackgroundRemovalRuntime,
  sourceCanvas: HTMLCanvasElement,
  maxDimension: number | undefined,
  settings: RemoveBackgroundOptions,
): Promise<{
  segmentationCanvas: HTMLCanvasElement;
  baseMask: MaskResult;
}> {
  const segmentationCanvas = fitCanvasToMaxDimensionDefaultSmoothing(
    sourceCanvas,
    maxDimension,
  );
  const baseMask = await runtime.predictMask(segmentationCanvas, {
    threshold: settings.threshold,
    // QB-2: no `edgeTolerance` here — the DeepLab extraction it feeds has no
    // colour-distance term to scale. The refine pipelines take it separately,
    // in the `refine-mask` worker call below.
    feather: settings.feather,
    softness: settings.feather,
  });

  return {
    segmentationCanvas,
    baseMask,
  };
}

async function buildSegmentationMask(
  runtime: BackgroundRemovalRuntime,
  sourceCanvas: HTMLCanvasElement,
  settings: RemoveBackgroundOptions,
  model: BackgroundRemovalModelEntry,
  segmentationDimension: number | undefined,
): Promise<{
  segmentationCanvas: HTMLCanvasElement;
  maskResult: MaskResult;
}> {
  if (model.pipeline === "worker-only") {
    const segmentationCanvas = fitCanvasToMaxDimensionDefaultSmoothing(
      sourceCanvas,
      segmentationDimension || model.segmentationMaxDimension,
    );
    const mask = await runtime.predictMask(segmentationCanvas, settings);
    return { segmentationCanvas, maskResult: mask };
  }

  if (model.pipeline === "deeplab-single") {
    const { segmentationCanvas, baseMask } = await runSinglePass(
      runtime,
      sourceCanvas,
      segmentationDimension || model.segmentationMaxDimension,
      settings,
    );
    return { segmentationCanvas, maskResult: baseMask };
  }

  if (model.pipeline === "deeplab-refine") {
    const { segmentationCanvas, baseMask } = await runSinglePass(
      runtime,
      sourceCanvas,
      segmentationDimension || model.segmentationMaxDimension,
      settings,
    );
    const refined = await refineMaskWithWorker(
      segmentationCanvas,
      baseMask,
      settings,
      0.55,
    );
    return { segmentationCanvas, maskResult: refined };
  }

  if (model.pipeline === "deeplab-hq") {
    const lowPass = await runSinglePass(runtime, sourceCanvas, 512, settings);
    const highPass = await runSinglePass(
      runtime,
      sourceCanvas,
      segmentationDimension || model.segmentationMaxDimension,
      settings,
    );
    const combined = combineMasks(
      [lowPass.baseMask, highPass.baseMask],
      highPass.baseMask.width,
      highPass.baseMask.height,
      [0.35, 0.65],
    );
    const refined = await refineMaskWithWorker(
      highPass.segmentationCanvas,
      combined,
      settings,
      0.8,
    );
    return {
      segmentationCanvas: highPass.segmentationCanvas,
      maskResult: refined,
    };
  }

  throw new Error(`Unsupported background removal pipeline: ${model.pipeline}`);
}

function resolveModel(
  modelId: string | null | undefined,
): BackgroundRemovalModelEntry {
  // NOTE: `!` — the static registry always contains an enabled default model,
  // so the `|| undefined` arm is unreachable (same as the original JS).
  return (
    getBackgroundRemovalModelById(modelId) || getDefaultBackgroundRemovalModel()
  )!;
}

async function resolveRuntime(model: BackgroundRemovalModelEntry): Promise<{
  runtime: BackgroundRemovalRuntime;
  resolvedModel: BackgroundRemovalModelEntry;
  fallbackNote: string | null;
}> {
  try {
    return {
      runtime: await loadBackgroundRemovalModel(model.id),
      resolvedModel: model,
      fallbackNote: null,
    };
  } catch (error) {
    if (model.id === "quickmatte-worker") {
      throw error;
    }

    // NOTE: `!` — see resolveModel(); the fallback model always exists.
    const fallbackModel = getDefaultBackgroundRemovalModel()!;
    return {
      runtime: await loadBackgroundRemovalModel(fallbackModel.id),
      resolvedModel: fallbackModel,
      fallbackNote: `Selected model could not start in this browser. Fell back to ${fallbackModel.label}.`,
    };
  }
}

export async function removeBackground(
  source: ImageSource,
  options: RemoveBackgroundOptions = {},
): Promise<BackgroundRemovalPreview> {
  const sourceCanvas = await sourceToCanvas(source);
  const selectedModel = resolveModel(options.modelId);
  const { runtime, resolvedModel, fallbackNote } =
    await resolveRuntime(selectedModel);
  const outputSourceCanvas = options.outputMaxDimension
    ? fitCanvasToMaxDimensionDefaultSmoothing(sourceCanvas, options.outputMaxDimension)
    : sourceCanvas;
  const originalCanvas = fitCanvasToMaxDimensionDefaultSmoothing(
    sourceCanvas,
    options.previewMaxDimension ||
      options.outputMaxDimension ||
      sourceCanvas.width,
  );

  const { maskResult } = await buildSegmentationMask(
    runtime,
    sourceCanvas,
    options,
    resolvedModel,
    options.segmentationMaxDimension || resolvedModel.segmentationMaxDimension,
  );

  const outputWidth = outputSourceCanvas.width;
  const outputHeight = outputSourceCanvas.height;
  // QS-3: the native mask is a few hundred pixels wide; the output can be
  // 12 Mpx, so the mask is usually upscaled 4–8×. Bilinear upscaling invents a
  // grey alpha band offset from the true edge and the compositor renders it as
  // a halo. When the upscale is large, seed with nearest and recover the edge
  // from the photographed colour with a band-limited guided pass; the feather
  // blur then only has to soften a correct edge, so it is halved (the shipped
  // /4 was compensating for the grey the guided step removes). Below 1.5× the
  // bilinear ramp is not the problem, so the original path is kept.
  const upscaleScale = outputWidth / maskResult.width;
  const useGuided = upscaleScale > 1.5;
  let resizedMask: Uint8ClampedArray;
  if (useGuided) {
    const photoContext = outputSourceCanvas.getContext("2d", {
      willReadFrequently: true,
    })!;
    const photoRGBA = photoContext.getImageData(
      0,
      0,
      outputWidth,
      outputHeight,
    ).data;
    resizedMask = refineMaskGuided(
      resizeMaskNearest(
        maskResult.mask,
        maskResult.width,
        maskResult.height,
        outputWidth,
        outputHeight,
      ),
      photoRGBA,
      outputWidth,
      outputHeight,
    );
  } else {
    resizedMask = resizeMask(
      maskResult.mask,
      maskResult.width,
      maskResult.height,
      outputWidth,
      outputHeight,
    );
  }
  const maskCanvas = createMaskCanvas(resizedMask, outputWidth, outputHeight);
  const featheredMask = blurMaskCanvas(
    maskCanvas,
    (options.feather || 12) / (useGuided ? 8 : 4),
  );
  const outputCanvas = composeBackgroundRemoval(
    outputSourceCanvas,
    featheredMask,
    options,
    options.backgroundImage || null,
  );

  return {
    canvas: outputCanvas,
    originalCanvas,
    width: outputCanvas.width,
    height: outputCanvas.height,
    sourceWidth: sourceCanvas.width,
    sourceHeight: sourceCanvas.height,
    model: resolvedModel.label,
    modelId: resolvedModel.id,
    tier: resolvedModel.tier,
    backend: runtime.backend,
    runtime: runtime.runtime,
    note: fallbackNote || runtime.note,
    warning: resolvedModel.warning || null,
  };
}
