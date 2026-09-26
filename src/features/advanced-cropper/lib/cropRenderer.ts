import {
  createCanvas,
  sourceToCanvas,
  type ImageSource,
} from "../../../shared/lib/canvasUtils.js";
import {
  buildCropShapePath,
  drawPreviewGuides,
  drawTransformedImage,
} from "./cropHelpers.js";
import {
  getOutputAspectRatio,
  getPreviewDimensions,
  type CropRect,
  type CropTransformOptions,
  type OffsetLimits,
} from "./cropMath.js";

/** Full options accepted by the render/export pipeline. */
export interface CropRenderOptions extends CropTransformOptions {
  transparentBackground?: boolean;
  backgroundColor?: string;
  previewBackgroundColor?: string;
  previewWidth?: number;
  previewHeight?: number;
  outputWidth?: number;
  scaleMultiplier?: number;
}

/** Result of a crop render: the surface plus the offsets actually applied. */
export interface CropPreviewResult {
  canvas: HTMLCanvasElement;
  aspectRatio: number;
  viewportRect: CropRect;
  appliedOffsets: { offsetX: number; offsetY: number };
  offsetLimits: OffsetLimits;
}

interface InternalRenderOptions {
  width: number;
  height: number;
  isPreview?: boolean;
}

function shouldFillBackground(
  options: CropRenderOptions,
  isPreview: boolean,
): boolean {
  if (options.shape === "rectangle") {
    return true;
  }

  if (!options.transparentBackground) {
    return true;
  }

  return isPreview;
}

function getBackgroundColor(
  options: CropRenderOptions,
  isPreview: boolean,
): string | null {
  if (!options.transparentBackground) {
    return options.backgroundColor || "#ffffff";
  }

  return isPreview ? options.previewBackgroundColor || "#f8fafc" : null;
}

async function renderCropCanvas(
  source: ImageSource,
  options: CropRenderOptions,
  renderOptions: InternalRenderOptions,
): Promise<CropPreviewResult> {
  const sourceCanvas = await sourceToCanvas(source);
  const aspectRatio = getOutputAspectRatio(options.aspectRatio);
  const canvas = createCanvas(renderOptions.width, renderOptions.height);
  // NOTE: original assumed a 2D context is always available (would throw a
  // TypeError otherwise); `!` keeps that behavior identical.
  const context = canvas.getContext("2d")!;
  const viewportRect: CropRect = {
    x: 0,
    y: 0,
    width: canvas.width,
    height: canvas.height,
  };
  const isPreview = Boolean(renderOptions.isPreview);
  const backgroundColor = getBackgroundColor(options, isPreview);

  if (shouldFillBackground(options, isPreview) && backgroundColor) {
    context.fillStyle = backgroundColor;
    context.fillRect(0, 0, canvas.width, canvas.height);
  }

  context.save();
  buildCropShapePath(
    context,
    options.shape || "rectangle",
    viewportRect,
    options,
  );
  context.clip();
  const transform = drawTransformedImage(
    context,
    sourceCanvas,
    viewportRect,
    options,
  );
  context.restore();

  if (isPreview) {
    drawPreviewGuides(context, viewportRect, options);
  }

  return {
    canvas,
    aspectRatio,
    viewportRect,
    appliedOffsets: {
      offsetX: transform.offsetX,
      offsetY: transform.offsetY,
    },
    offsetLimits: transform.offsetLimits,
  };
}

export async function renderCropPreview(
  source: ImageSource,
  options: CropRenderOptions = {},
): Promise<CropPreviewResult> {
  const previewSize = getPreviewDimensions(options.aspectRatio, {
    width: options.previewWidth,
    height: options.previewHeight,
  });

  return renderCropCanvas(source, options, {
    width: previewSize.width,
    height: previewSize.height,
    isPreview: true,
  });
}

export async function exportCroppedImage(
  source: ImageSource,
  options: CropRenderOptions = {},
): Promise<HTMLCanvasElement> {
  const aspectRatio = getOutputAspectRatio(options.aspectRatio);
  const outputWidth = Math.max(
    64,
    Math.round((options.outputWidth || 1200) * (options.scaleMultiplier || 1)),
  );
  const outputHeight = Math.max(64, Math.round(outputWidth / aspectRatio));
  const result = await renderCropCanvas(source, options, {
    width: outputWidth,
    height: outputHeight,
    isPreview: false,
  });

  return result.canvas;
}
