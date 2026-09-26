import {
  createCanvas,
  sourceToCanvas,
  type ImageSource,
} from "../../../shared/lib/canvasUtils.js";
import { DEFAULT_SORTED_CHARSET } from "./asciiConstants.js";
import { clamp, getCharsetString, normalizeScale } from "./asciiHelpers.js";

/** Per-pixel RGBA quadruple emitted alongside each character. */
export type AsciiColorRow = [number, number, number, number];

/** Output of `imageToAscii`; consumed by preview, export and metadata helpers. */
export type AsciiResult = {
  text: string;
  rows: string[];
  width: number;
  height: number;
  charset: string;
  colorRows: AsciiColorRow[][] | null;
};

/** Conversion options; every field keeps the historical JS default. */
export type AsciiRenderOptions = {
  size?: readonly number[] | null;
  charset?: string | readonly string[] | null;
  fixScaling?: boolean;
  scale?: number | readonly number[] | null;
  sharpness?: number;
  brightness?: number;
  contrast?: number;
  invert?: boolean;
  sortChars?: boolean;
  colorful?: boolean;
};

/** Glyph-measurement options accepted by `getBrightnessOfChar`. */
export type AsciiCharBrightnessOptions = {
  fontSize?: number;
  fontFamily?: string;
};

/** Canvas painting options accepted by `renderAsciiToCanvas`. */
export type AsciiCanvasOptions = {
  fontSize?: number;
  fontFamily?: string;
  lineHeight?: number;
  padding?: number;
  textColor?: string;
  backgroundColor?: string;
  colorful?: boolean;
};

const CHAR_BRIGHTNESS_CACHE = new Map<string, number>();

/** A "lit" pixel is any channel above zero; `?? 0` only satisfies index reads. */
function countLitPixels(imageData: ImageData): number {
  let count = 0;

  for (let index = 0; index < imageData.data.length; index += 4) {
    const red = imageData.data[index] ?? 0;
    const green = imageData.data[index + 1] ?? 0;
    const blue = imageData.data[index + 2] ?? 0;
    const alpha = imageData.data[index + 3] ?? 0;

    if (red > 0 || green > 0 || blue > 0 || alpha > 0) {
      count += 1;
    }
  }

  return count;
}

export function getBrightnessOfChar(
  char: string,
  options: AsciiCharBrightnessOptions = {},
): number {
  const fontSize = options.fontSize || 20;
  const fontFamily = options.fontFamily || "monospace";
  const cacheKey = `${char}__${fontSize}__${fontFamily}`;

  if (CHAR_BRIGHTNESS_CACHE.has(cacheKey)) {
    // Cache hit is guarded above, so the entry is present.
    return CHAR_BRIGHTNESS_CACHE.get(cacheKey) as number;
  }

  const canvas = createCanvas(fontSize * 3, fontSize * 3);
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Unable to acquire 2D canvas context");
  }
  ctx.fillStyle = "#000000";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = "#ffffff";
  ctx.font = `${fontSize}px ${fontFamily}`;
  ctx.textBaseline = "top";
  ctx.fillText(char, fontSize * 0.4, fontSize * 0.2);

  const brightness = countLitPixels(
    ctx.getImageData(0, 0, canvas.width, canvas.height),
  );
  CHAR_BRIGHTNESS_CACHE.set(cacheKey, brightness);
  return brightness;
}

export function sortCharsetByBrightness(
  charset: string | readonly string[],
  options: AsciiCharBrightnessOptions = {},
): string[] {
  return [...getCharsetString(charset, DEFAULT_SORTED_CHARSET)].sort(
    (left, right) => {
      const brightnessDifference =
        getBrightnessOfChar(left, options) -
        getBrightnessOfChar(right, options);

      if (brightnessDifference !== 0) {
        return brightnessDifference;
      }

      return left.localeCompare(right);
    },
  );
}

function applyBrightnessContrast(
  imageData: ImageData,
  brightness: number,
  contrast: number,
  invert: boolean,
): ImageData {
  const result = new ImageData(
    new Uint8ClampedArray(imageData.data),
    imageData.width,
    imageData.height,
  );

  const contrastFactor = Math.max(0, contrast);

  for (let index = 0; index < result.data.length; index += 4) {
    for (let channel = 0; channel < 3; channel += 1) {
      const original = (result.data[index + channel] ?? 0) * brightness;
      const contrasted = 128 + (original - 128) * contrastFactor;
      result.data[index + channel] = invert
        ? 255 - clamp(contrasted, 0, 255)
        : clamp(contrasted, 0, 255);
    }
  }

  return result;
}

function createBlurredData(imageData: ImageData): ImageData {
  const { width, height, data } = imageData;
  const blurred = new Uint8ClampedArray(data.length);

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const sums = [0, 0, 0, 0];
      let total = 0;

      for (let offsetY = -1; offsetY <= 1; offsetY += 1) {
        for (let offsetX = -1; offsetX <= 1; offsetX += 1) {
          const sampleX = clamp(x + offsetX, 0, width - 1);
          const sampleY = clamp(y + offsetY, 0, height - 1);
          const sampleIndex = (sampleY * width + sampleX) * 4;
          total += 1;

          for (let channel = 0; channel < 4; channel += 1) {
            sums[channel] =
              (sums[channel] ?? 0) + (data[sampleIndex + channel] ?? 0);
          }
        }
      }

      const targetIndex = (y * width + x) * 4;
      for (let channel = 0; channel < 4; channel += 1) {
        blurred[targetIndex + channel] = (sums[channel] ?? 0) / total;
      }
    }
  }

  return new ImageData(blurred, width, height);
}

function applySharpness(imageData: ImageData, sharpness: number): ImageData {
  if (sharpness === 1) {
    return imageData;
  }

  const blurred = createBlurredData(imageData);
  const result = new Uint8ClampedArray(imageData.data.length);

  for (let index = 0; index < imageData.data.length; index += 1) {
    const original = imageData.data[index] ?? 0;
    const softened = blurred.data[index] ?? 0;
    result[index] = clamp(softened + (original - softened) * sharpness, 0, 255);
  }

  return new ImageData(result, imageData.width, imageData.height);
}

function luminance(red: number, green: number, blue: number): number {
  return Math.round(red * 0.299 + green * 0.587 + blue * 0.114);
}

export async function imageToAscii(
  source: ImageSource,
  options: AsciiRenderOptions = {},
): Promise<AsciiResult> {
  const {
    size = null,
    charset = null,
    fixScaling = true,
    scale = 1,
    sharpness = 1,
    brightness = 1,
    contrast = 1,
    invert = false,
    sortChars = false,
    colorful = false,
  } = options;

  const sourceCanvas = await sourceToCanvas(source);
  const baseWidth = size?.[0] ?? sourceCanvas.width;
  const baseHeight = size?.[1] ?? sourceCanvas.height;
  const [scaleX, scaleY] = normalizeScale(scale);
  const targetWidth = Math.max(
    1,
    Math.floor(baseWidth * scaleX * (fixScaling ? 2 : 1)),
  );
  const targetHeight = Math.max(1, Math.floor(baseHeight * scaleY));
  const sortedCharset = sortChars
    ? sortCharsetByBrightness(charset || DEFAULT_SORTED_CHARSET).join("")
    : getCharsetString(charset, DEFAULT_SORTED_CHARSET);

  const scaledCanvas = createCanvas(targetWidth, targetHeight);
  const scaledContext = scaledCanvas.getContext("2d", {
    willReadFrequently: true,
  });
  if (!scaledContext) {
    throw new Error("Unable to acquire 2D canvas context");
  }
  scaledContext.imageSmoothingEnabled = true;
  scaledContext.imageSmoothingQuality = "high";
  scaledContext.drawImage(sourceCanvas, 0, 0, targetWidth, targetHeight);

  const baseData = scaledContext.getImageData(0, 0, targetWidth, targetHeight);
  const adjusted = applySharpness(
    applyBrightnessContrast(baseData, brightness, contrast, invert),
    sharpness,
  );

  const rows: string[] = [];
  const colorRows: AsciiColorRow[][] = [];
  const { data } = adjusted;

  for (let y = 0; y < targetHeight; y += 1) {
    let row = "";
    const rowColors: AsciiColorRow[] = [];

    for (let x = 0; x < targetWidth; x += 1) {
      const index = (y * targetWidth + x) * 4;
      const red = data[index] ?? 0;
      const green = data[index + 1] ?? 0;
      const blue = data[index + 2] ?? 0;
      const alpha = data[index + 3] ?? 0;
      const grayscale = luminance(red, green, blue);
      const charsetIndex = Math.min(
        sortedCharset.length - 1,
        Math.floor((grayscale * sortedCharset.length) / 256),
      );
      // `sortedCharset` is never empty (getCharsetString supplies a fallback),
      // so the character lookup cannot be undefined.
      row += sortedCharset[charsetIndex] as string;
      rowColors.push([red, green, blue, alpha]);
    }

    rows.push(row);
    colorRows.push(rowColors);
  }

  return {
    text: rows.join("\n"),
    rows,
    width: targetWidth,
    height: targetHeight,
    charset: sortedCharset,
    colorRows: colorful ? colorRows : null,
  };
}

export function renderAsciiToCanvas(
  asciiResult: AsciiResult,
  options: AsciiCanvasOptions = {},
): HTMLCanvasElement {
  const {
    fontSize = 10,
    fontFamily = '"SFMono-Regular", Consolas, monospace',
    lineHeight = 1.15,
    padding = 16,
    textColor = "#f5f7fa",
    backgroundColor = "#111318",
    colorful = false,
  } = options;

  // NOTE (behavior freeze): the `${asciiResult}` string-coercion fallback is kept
  // verbatim even though every caller now passes a typed AsciiResult with `rows`.
  const rows = asciiResult.rows || `${asciiResult}`.split("\n");
  const colorRows = asciiResult.colorRows;
  const tempCanvas = createCanvas(1, 1);
  const tempContext = tempCanvas.getContext("2d");
  if (!tempContext) {
    throw new Error("Unable to acquire 2D canvas context");
  }
  tempContext.font = `${fontSize}px ${fontFamily}`;

  const characterWidth = Math.max(
    1,
    Math.ceil(tempContext.measureText("M").width),
  );
  const linePixelHeight = Math.max(1, Math.ceil(fontSize * lineHeight));
  const maxColumns = rows.reduce(
    (largest, row) => Math.max(largest, row.length),
    0,
  );

  const canvas = createCanvas(
    maxColumns * characterWidth + padding * 2,
    rows.length * linePixelHeight + padding * 2,
  );
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Unable to acquire 2D canvas context");
  }
  if (backgroundColor !== "transparent") {
    ctx.fillStyle = backgroundColor;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
  ctx.font = `${fontSize}px ${fontFamily}`;
  ctx.textBaseline = "top";
  ctx.fillStyle = textColor;

  rows.forEach((row, rowIndex) => {
    const y = padding + rowIndex * linePixelHeight;
    const rowColors = colorRows?.[rowIndex];

    if (colorful && rowColors) {
      [...row].forEach((character, columnIndex) => {
        // `rowColors` is built one entry per `row` character, so the index is in range.
        const pixel = rowColors[columnIndex] as AsciiColorRow;
        const [red, green, blue, alpha] = pixel;
        ctx.fillStyle = `rgba(${red}, ${green}, ${blue}, ${alpha / 255})`;
        ctx.fillText(character, padding + columnIndex * characterWidth, y);
      });
      return;
    }

    ctx.fillStyle = textColor;
    ctx.fillText(row, padding, y);
  });

  return canvas;
}
