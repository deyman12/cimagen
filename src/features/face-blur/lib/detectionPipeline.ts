/**
 * Face-blur detection pipeline (formerly src/utils/face-blur/detectionPipeline.js
 * — behavior unchanged). Turns an image source into normalized `FaceDetection[]`.
 */
import {
  sourceToCanvas,
  type ImageSource,
} from "../../../shared/lib/canvasUtils.js";
import { loadFaceBlurModel } from "./modelLoader.js";
import {
  fitCanvasToMaxDimension,
  type FaceDetection,
} from "./faceBlurHelpers.js";
import { PREVIEW_MAX_DIMENSION } from "./faceBlurConstants.js";

/** Options for a `detectFaces()` run. */
export interface DetectFacesOptions {
  modelId?: string | null;
  previewMaxDimension?: number;
  detectionSensitivity?: number;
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
    detectionSensitivity: options.detectionSensitivity,
    maxDetectedFaces: options.maxDetectedFaces,
  });

  return {
    backend: runtime.backend,
    model: runtime.label,
    modelId: runtime.id,
    note: runtime.note,
    warning: runtime.warning || null,
    previewCanvas,
    faces: detections.map((face, index) => ({
      ...face,
      id: face.id || `face-${index}`,
      active: true,
    })),
  };
}

export { syncFaceActivity } from "./faceBlurHelpers.js";
