/**
 * Face-blur detection pipeline (formerly src/utils/face-blur/detectionPipeline.js
 * — behavior unchanged). Turns an image source into normalized `FaceDetection[]`.
 */
import {
  fitCanvasToMaxDimension,
  sourceToCanvas,
  type ImageSource,
} from "../../../shared/lib/canvasUtils.js";
import { loadFaceBlurModel } from "./modelLoader.js";
import type { FaceDetection } from "./faceBlurHelpers.js";
import { PREVIEW_MAX_DIMENSION } from "./faceBlurConstants.js";

/** Options for a `detectFaces()` run. */
export interface DetectFacesOptions {
  modelId?: string | null;
  previewMaxDimension?: number;
  minFaceConfidence?: number;
  maxDetectedFaces?: number;
}

/** Result envelope returned by `detectFaces()`. */
export interface FaceDetectionResult {
  backend: string;
  model: string;
  modelId: string;
  note: string;
  warning: string | null;
  previewCanvas: HTMLCanvasElement;
  /** Full-resolution source edge, before `fitCanvasToMaxDimension`. The preview
   *  needs it to compute how far it was downscaled so its absolute-pixel blur
   *  can be scaled to match the (full-resolution) export. */
  sourceWidth: number;
  sourceHeight: number;
  faces: FaceDetection[];
}

export async function detectFaces(
  source: ImageSource,
  options: DetectFacesOptions = {},
): Promise<FaceDetectionResult> {
  const sourceCanvas = await sourceToCanvas(source);
  const previewCanvas = fitCanvasToMaxDimension(
    sourceCanvas,
    options.previewMaxDimension || PREVIEW_MAX_DIMENSION,
  );
  const runtime = await loadFaceBlurModel(options.modelId);
  const detections = await runtime.detect(previewCanvas, {
    minFaceConfidence: options.minFaceConfidence,
    maxDetectedFaces: options.maxDetectedFaces,
  });

  return {
    backend: runtime.backend,
    model: runtime.label,
    modelId: runtime.id,
    note: runtime.note,
    warning: runtime.warning || null,
    previewCanvas,
    sourceWidth: sourceCanvas.width,
    sourceHeight: sourceCanvas.height,
    faces: detections.map((face, index) => ({
      ...face,
      id: face.id || `face-${index}`,
      active: true,
    })),
  };
}

export { syncFaceActivity } from "./faceBlurHelpers.js";
