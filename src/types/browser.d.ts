// Ambient declarations for non-standard browser APIs used as optional features.

interface DetectedFace {
  readonly boundingBox: DOMRectReadOnly;
}

/** Experimental Chromium-only FaceDetector API; feature-detect before use. */
interface FaceDetectorLike {
  detect(source: CanvasImageSource): Promise<readonly DetectedFace[]>;
}

interface FaceDetectorConstructorLike {
  new (options?: {
    fast?: boolean;
    maxDetectedFaces?: number;
  }): FaceDetectorLike;
}

interface Window {
  readonly FaceDetector?: FaceDetectorConstructorLike;
}
