/**
 * Face-blur render pipeline (formerly src/utils/face-blur/blurPipeline.js —
 * behavior unchanged). High level entry points over applyFaceBlurToCanvas.
 */
import {
  fitCanvasToMaxDimension,
  sourceToCanvas,
  type ImageSource,
} from "../../../shared/lib/canvasUtils.js";
import type { FaceDetection } from "./faceBlurHelpers.js";
import {
  applyFaceBlurToCanvas,
  type FaceBlurRenderSettings,
} from "./faceBlurCanvas.js";

/** Render settings plus the optional working-canvas downscale limit. */
export type FaceBlurRenderOptions = FaceBlurRenderSettings & {
  previewMaxDimension?: number;
};

export async function renderFaceBlur(
  source: ImageSource,
  faces: FaceDetection[],
  options: FaceBlurRenderOptions = {},
): Promise<HTMLCanvasElement> {
  const sourceCanvas = await sourceToCanvas(source);
  const workingCanvas = options.previewMaxDimension
    ? fitCanvasToMaxDimension(sourceCanvas, options.previewMaxDimension)
    : sourceCanvas;

  return applyFaceBlurToCanvas(workingCanvas, faces, options);
}

export function renderFaceBlurPreview(
  previewCanvas: HTMLCanvasElement | null,
  faces: FaceDetection[],
  settings: FaceBlurRenderSettings,
): HTMLCanvasElement | null {
  if (!previewCanvas) {
    return null;
  }

  return applyFaceBlurToCanvas(previewCanvas, faces, settings);
}

export { applyFaceBlurToCanvas } from "./faceBlurCanvas.js";
