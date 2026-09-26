import {
  createCanvas,
  sourceToCanvas,
  type ImageSource,
} from "../../../shared/lib/canvasUtils.js";
import type { LineArtMode, LineArtThickness } from "./lineArtConstants.js";
import {
  autoContrast,
  boxBlur,
  cleanupSpecks,
  dilate,
  erode,
  hysteresisThreshold,
  imageDataToGray,
  normalizeMap,
  runDifferenceOfGaussian,
  runLaplacian,
  runSobel,
  runThresholdEdges,
  sharpen,
} from "./lineArtFilters.js";
import {
  getPreviewSize,
  parseHexColor,
  resolveColors,
} from "./lineArtHelpers.js";

/**
 * Options accepted by createLineArt (a subset of settings plus maxDimension).
 * `background`/`customBackground`/`invert` are carried through from settings by
 * callers but ignored by the processor; only renderLineArtCanvas consumes them.
 */
export type LineArtProcessorOptions = {
  mode?: LineArtMode;
  threshold?: number;
  lowThreshold?: number;
  highThreshold?: number;
  brightness?: number;
  contrast?: number;
  blur?: number;
  sharpen?: number;
  noiseReduction?: number;
  edgeStrength?: number;
  cleanupLevel?: number;
  thickness?: LineArtThickness;
  autoContrast?: boolean;
  maxDimension?: number;
  background?: string;
  customBackground?: string;
  invert?: boolean;
};

/** Binary edge map plus metadata returned by createLineArt. */
export type LineArtResult = {
  width: number;
  height: number;
  sourceWidth: number;
  sourceHeight: number;
  binary: Uint8Array;
  coverage: number;
};

/** Options for rasterising a LineArtResult onto a canvas. */
export type LineArtRenderOptions = {
  background?: string;
  customBackground?: string;
  invert?: boolean;
  scale?: number;
};

export async function createLineArt(
  source: ImageSource,
  options: LineArtProcessorOptions = {},
): Promise<LineArtResult> {
  const sourceCanvas = await sourceToCanvas(source);
  const previewSize = getPreviewSize(
    sourceCanvas.width,
    sourceCanvas.height,
    options.maxDimension || 1200,
  );
  const workingCanvas = createCanvas(previewSize.width, previewSize.height);
  // `!` preserves the original TypeError on a null 2D context (behavior frozen).
  const workingContext = workingCanvas.getContext("2d", {
    willReadFrequently: true,
  })!;
  workingContext.imageSmoothingEnabled = true;
  workingContext.imageSmoothingQuality = "high";
  workingContext.drawImage(
    sourceCanvas,
    0,
    0,
    previewSize.width,
    previewSize.height,
  );
  const imageData = workingContext.getImageData(
    0,
    0,
    previewSize.width,
    previewSize.height,
  );
  const brightness = options.brightness ?? 1;
  const contrast = options.contrast ?? 1;
  const blur = Math.round(options.blur || 0);
  const sharpenAmount = options.sharpen || 0;
  const noiseReduction = options.noiseReduction || 0;
  const cleanupLevel = Math.round(options.cleanupLevel || 0);
  const threshold = options.threshold ?? 95;
  const lowThreshold = options.lowThreshold ?? Math.max(20, threshold * 0.55);
  const highThreshold = options.highThreshold ?? threshold;
  const edgeStrength = options.edgeStrength ?? 1;
  const thickness = options.thickness || "normal";

  let grayscale = imageDataToGray(imageData, brightness, contrast);
  if (options.autoContrast) {
    grayscale = autoContrast(grayscale);
  }
  grayscale = boxBlur(grayscale, previewSize.width, previewSize.height, blur);
  grayscale = sharpen(
    grayscale,
    previewSize.width,
    previewSize.height,
    sharpenAmount,
  );
  if (noiseReduction > 0) {
    grayscale = boxBlur(
      grayscale,
      previewSize.width,
      previewSize.height,
      Math.round(noiseReduction),
    );
  }

  let edgeMap: Float32Array;
  switch (options.mode) {
    case "laplacian":
      edgeMap = runLaplacian(grayscale, previewSize.width, previewSize.height);
      break;
    case "threshold":
      edgeMap = runThresholdEdges(
        grayscale,
        previewSize.width,
        previewSize.height,
      );
      break;
    case "dog":
      edgeMap = runDifferenceOfGaussian(
        grayscale,
        previewSize.width,
        previewSize.height,
      );
      break;
    default:
      edgeMap = runSobel(grayscale, previewSize.width, previewSize.height);
      break;
  }

  edgeMap = normalizeMap(edgeMap, edgeStrength);
  let binary = hysteresisThreshold(
    edgeMap,
    previewSize.width,
    previewSize.height,
    lowThreshold,
    highThreshold,
  );
  binary = cleanupSpecks(
    binary,
    previewSize.width,
    previewSize.height,
    cleanupLevel,
  );

  if (thickness === "thick") {
    binary = dilate(binary, previewSize.width, previewSize.height, 1);
  }

  if (thickness === "thin") {
    binary = erode(binary, previewSize.width, previewSize.height, 1);
  }

  return {
    width: previewSize.width,
    height: previewSize.height,
    sourceWidth: sourceCanvas.width,
    sourceHeight: sourceCanvas.height,
    binary,
    coverage:
      binary.reduce((total, value) => total + (value ? 1 : 0), 0) /
      (previewSize.width * previewSize.height),
  };
}

export function renderLineArtCanvas(
  result: LineArtResult,
  options: LineArtRenderOptions = {},
): HTMLCanvasElement {
  const scale = Math.max(1, options.scale || 1);
  const colors = resolveColors(
    options.background || "#ffffff",
    options.customBackground || "#ffffff",
    options.invert || false,
  );
  const baseCanvas = createCanvas(result.width, result.height);
  // `!` preserves the original TypeError on a null 2D context (behavior frozen).
  const baseContext = baseCanvas.getContext("2d")!;
  const imageData = baseContext.createImageData(result.width, result.height);
  const [backgroundRed, backgroundGreen, backgroundBlue] =
    colors.background === "transparent"
      ? ([0, 0, 0] as [number, number, number])
      : parseHexColor(colors.background);
  const [lineRed, lineGreen, lineBlue] = parseHexColor(colors.line);

  for (let index = 0; index < result.binary.length; index += 1) {
    const pixelIndex = index * 4;
    const active = Boolean(result.binary[index]);
    const isTransparentBackground = colors.background === "transparent";
    const red = active ? lineRed : backgroundRed;
    const green = active ? lineGreen : backgroundGreen;
    const blue = active ? lineBlue : backgroundBlue;
    const alpha = active ? 255 : isTransparentBackground ? 0 : 255;

    imageData.data[pixelIndex] = red;
    imageData.data[pixelIndex + 1] = green;
    imageData.data[pixelIndex + 2] = blue;
    imageData.data[pixelIndex + 3] = alpha;
  }

  baseContext.putImageData(imageData, 0, 0);

  if (scale === 1) {
    return baseCanvas;
  }

  const scaledCanvas = createCanvas(
    result.width * scale,
    result.height * scale,
  );
  // `!` preserves the original TypeError on a null 2D context (behavior frozen).
  const scaledContext = scaledCanvas.getContext("2d")!;
  scaledContext.imageSmoothingEnabled = false;
  scaledContext.drawImage(
    baseCanvas,
    0,
    0,
    scaledCanvas.width,
    scaledCanvas.height,
  );
  return scaledCanvas;
}
