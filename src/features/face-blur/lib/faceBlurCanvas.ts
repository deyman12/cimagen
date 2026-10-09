/**
 * Face-blur canvas masking pipeline (formerly src/utils/face-blur/faceBlurCanvas.js
 * — behavior unchanged). Renders the processed region and alpha-mask over each
 * active face. The 2D contexts here always belong to canvases created locally,
 * so the `!` assertions only satisfy `strict`.
 */
import { createCanvas } from "../../../shared/lib/canvasUtils.js";
import { clamp, type FaceDetection } from "./faceBlurHelpers.js";
import type { FaceBlurEffect, FaceMaskShape } from "./faceBlurConstants.js";

/**
 * Settings consumed by the render pipeline. Every field is optional because the
 * masking code reads them with `||` fallbacks (e.g. `settings.strength || 12`);
 * the full `FaceBlurSettings` state is a superset and stays assignable.
 */
export interface FaceBlurRenderSettings {
  effect?: FaceBlurEffect;
  strength?: number;
  padding?: number;
  feather?: number;
  shape?: FaceMaskShape;
  /**
   * Multiplier for every *absolute-pixel* spatial parameter (blur radius,
   * pixelate block, feather width). The interactive preview runs on a canvas
   * downscaled to `PREVIEW_MAX_DIMENSION`, while the export runs on the full
   * source; a radius calibrated in source pixels applied unchanged to a smaller
   * canvas over-blurs the preview, so it no longer mirrors the downloaded file.
   * The preview passes the downscale factor (`previewEdge / sourceEdge`); the
   * export leaves this at its default `1`, which is the exact pre-fix behaviour,
   * and `strength` stays a full-resolution control (`blurRadiusPx` is unchanged).
   */
  pixelScale?: number;
}

/** NOTE: canvases here are created via createCanvas(); getContext("2d") never returns null. */
function ctx2d(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  return canvas.getContext("2d")!;
}

/**
 * The blur radius (CSS px) a `strength` produces. Both this and
 * `pixelateBlockSizePx` are exported pure so the *direction* of the control is
 * machine-locked: for the blur, larger strength → larger radius → smoother
 * output, and for pixelate, larger strength → larger block → coarser output.
 * Neither is inverted, which is what Q5-5 was asked to confirm — the
 * observation "smaller value looks stronger" was not a code inversion, so the
 * label and the mapping stay as they are and a rendered-pixel test
 * (`tests/tools/face-blur.spec.ts`) plus these helpers pin the direction
 * against a future refactor silently flipping it.
 */
export function blurRadiusPx(strength: number | undefined): number {
  return clamp(strength || 14, 2, 36);
}

/** The mosaic/pixelate block size a `strength` produces. */
export function pixelateBlockSizePx(strength: number | undefined): number {
  return clamp(Math.round(strength || 12), 4, 32);
}

/**
 * Clamp the preview downscale factor into the safe range. The preview canvas is
 * produced by `fitCanvasToMaxDimension`, so `edge / source` is already ≤ 1; the
 * lower bound stops a degenerate 0 from collapsing the blur to nothing, and a
 * factor ≥ 1 (an un-downscaled preview) returns `1` so the preview is byte-equal
 * to the export path. Exported pure so the parity rule is unit-testable without
 * a DOM (the Vitest env has no canvas).
 */
export function resolvePixelScale(scale: number | undefined): number {
  if (!Number.isFinite(scale as number)) return 1;
  return clamp(scale as number, 0.05, 1);
}

/** The blur radius actually applied at a working-canvas scale. */
export function appliedBlurRadiusPx(
  strength: number | undefined,
  scale: number | undefined,
): number {
  return Math.max(0.1, blurRadiusPx(strength) * resolvePixelScale(scale));
}

/** The pixelate block actually applied at a working-canvas scale (≥ 1 px). */
export function appliedPixelateBlockPx(
  strength: number | undefined,
  scale: number | undefined,
): number {
  return Math.max(1, Math.round(pixelateBlockSizePx(strength) * resolvePixelScale(scale)));
}

/** The feather width actually applied at a working-canvas scale. */
export function appliedFeatherPx(
  feather: number | undefined,
  scale: number | undefined,
): number {
  return clamp(feather || 8, 0, 32) * resolvePixelScale(scale);
}

function extractRegion(
  sourceCanvas: HTMLCanvasElement,
  x: number,
  y: number,
  width: number,
  height: number,
): HTMLCanvasElement {
  const regionCanvas = createCanvas(width, height);
  ctx2d(regionCanvas).drawImage(
    sourceCanvas,
    x,
    y,
    width,
    height,
    0,
    0,
    width,
    height,
  );
  return regionCanvas;
}

function createProcessedRegion(
  regionCanvas: HTMLCanvasElement,
  settings: FaceBlurRenderSettings,
): HTMLCanvasElement {
  const output = createCanvas(regionCanvas.width, regionCanvas.height);
  const context = ctx2d(output);

  if (settings.effect === "pixelate" || settings.effect === "mosaic") {
    const amount = appliedPixelateBlockPx(settings.strength, settings.pixelScale);
    const widthScale = Math.max(1, Math.round(regionCanvas.width / amount));
    const heightScale = Math.max(1, Math.round(regionCanvas.height / amount));
    const tiny = createCanvas(widthScale, heightScale);
    const tinyContext = ctx2d(tiny);
    tinyContext.imageSmoothingEnabled = true;
    tinyContext.drawImage(regionCanvas, 0, 0, widthScale, heightScale);
    context.imageSmoothingEnabled = false;
    context.drawImage(tiny, 0, 0, output.width, output.height);
    return output;
  }

  context.filter = `blur(${appliedBlurRadiusPx(settings.strength, settings.pixelScale)}px)`;
  context.drawImage(regionCanvas, 0, 0);
  context.filter = "none";
  return output;
}

function applyMask(
  regionCanvas: HTMLCanvasElement,
  processedCanvas: HTMLCanvasElement,
  settings: FaceBlurRenderSettings,
): HTMLCanvasElement {
  const masked = createCanvas(regionCanvas.width, regionCanvas.height);
  const context = ctx2d(masked);
  context.drawImage(processedCanvas, 0, 0);
  context.globalCompositeOperation = "destination-in";

  const feather = appliedFeatherPx(settings.feather, settings.pixelScale);
  const maskCanvas = createCanvas(regionCanvas.width, regionCanvas.height);
  const maskContext = ctx2d(maskCanvas);
  maskContext.fillStyle = "#ffffff";

  if (settings.shape === "oval") {
    maskContext.beginPath();
    maskContext.ellipse(
      regionCanvas.width / 2,
      regionCanvas.height / 2,
      regionCanvas.width / 2 - 2,
      regionCanvas.height / 2 - 2,
      0,
      0,
      Math.PI * 2,
    );
    maskContext.fill();
  } else {
    maskContext.fillRect(0, 0, regionCanvas.width, regionCanvas.height);
  }

  if (feather > 0) {
    const softened = createCanvas(regionCanvas.width, regionCanvas.height);
    const softenedContext = ctx2d(softened);
    softenedContext.filter = `blur(${feather / 2}px)`;
    softenedContext.drawImage(maskCanvas, 0, 0);
    softenedContext.filter = "none";
    context.drawImage(softened, 0, 0);
  } else {
    context.drawImage(maskCanvas, 0, 0);
  }

  context.globalCompositeOperation = "source-over";
  return masked;
}

export function applyFaceBlurToCanvas(
  sourceCanvas: HTMLCanvasElement,
  faces: FaceDetection[],
  settings: FaceBlurRenderSettings,
): HTMLCanvasElement {
  const output = createCanvas(sourceCanvas.width, sourceCanvas.height);
  const context = ctx2d(output);
  context.drawImage(sourceCanvas, 0, 0);

  const expanded = settings.padding || 0.2;

  faces
    .filter((face) => face.active)
    .forEach((face) => {
      const x = clamp(face.x * sourceCanvas.width, 0, sourceCanvas.width);
      const y = clamp(face.y * sourceCanvas.height, 0, sourceCanvas.height);
      const width = clamp(
        face.width * sourceCanvas.width,
        1,
        sourceCanvas.width,
      );
      const height = clamp(
        face.height * sourceCanvas.height,
        1,
        sourceCanvas.height,
      );
      const padX = width * expanded;
      const padY = height * expanded;
      const regionX = clamp(Math.round(x - padX / 2), 0, sourceCanvas.width);
      const regionY = clamp(Math.round(y - padY / 2), 0, sourceCanvas.height);
      const regionWidth = Math.min(
        sourceCanvas.width - regionX,
        Math.round(width + padX),
      );
      const regionHeight = Math.min(
        sourceCanvas.height - regionY,
        Math.round(height + padY),
      );

      const regionCanvas = extractRegion(
        sourceCanvas,
        regionX,
        regionY,
        regionWidth,
        regionHeight,
      );
      const processedRegion = createProcessedRegion(regionCanvas, settings);
      const masked = applyMask(regionCanvas, processedRegion, settings);
      context.drawImage(masked, regionX, regionY);
    });

  return output;
}
