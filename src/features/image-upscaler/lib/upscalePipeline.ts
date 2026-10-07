import { sourceToCanvas } from "../../../shared/lib/canvasUtils.js";
import type { ImageSource } from "../../../shared/lib/canvasUtils.js";
import { fitCanvasToMaxDimension } from "../../../shared/lib/canvasUtils.js";
import { loadUpscalerModel } from "./modelLoader.js";
import type {
  UpscaledResult,
  UpscaleOptions,
  UpscalerMetaCanvas,
} from "./upscalerTypes.js";

export async function upscaleImage(
  source: ImageSource,
  options: UpscaleOptions = {},
): Promise<UpscaledResult> {
  const startedAt = performance.now();
  const sourceCanvas = await sourceToCanvas(source);
  const scale = options.scale || 2;
  const inputCanvas = options.previewMaxDimension
    ? fitCanvasToMaxDimension(sourceCanvas, options.previewMaxDimension)
    : sourceCanvas;

  options.onStatus?.("Loading model");
  const model = await loadUpscalerModel(options.modelId);
  options.onStatus?.(`Using ${model.label}`);

  const canvas = await model.upscale(inputCanvas, options, options.onStatus);
  const upscalerMeta = (canvas as UpscalerMetaCanvas).__upscalerMeta;

  return {
    backend: upscalerMeta?.backend || model.backend || "cpu",
    canvas,
    inputCanvas,
    model: model.label,
    modelId: model.id,
    remoteModelPath:
      upscalerMeta?.remoteModelPath ||
      model.remoteModelPaths?.[scale] ||
      null,
    tier: model.tier,
    runtime: model.runtime,
    expectedOutputWidth: sourceCanvas.width * scale,
    expectedOutputHeight: sourceCanvas.height * scale,
    sourceWidth: sourceCanvas.width,
    sourceHeight: sourceCanvas.height,
    outputWidth: canvas.width,
    outputHeight: canvas.height,
    processingTimeMs: performance.now() - startedAt,
  };
}
