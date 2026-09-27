/**
 * Image degradation utility
 * Creates realistic low-resolution effects with multiple degradation techniques
 *
 * Pixel/index reads use `?? 0` only to satisfy noUncheckedIndexedAccess; the loop
 * guards keep every index in bounds (data length is a multiple of 4), so the
 * fallbacks are unreachable at runtime and never reorder or alter the math.
 * `getContext("2d")!` is justified the same way: the original JS dereferenced
 * the context unguarded and would have thrown on null, so `!` preserves that.
 */

/** Options accepted by degradeImage; mirrors the JS destructured defaults exactly. */
export type DegradeImageOptions = {
  /** Degradation strength, 1-100. */
  level?: number;
  addJpegArtifacts?: boolean;
  addBlur?: boolean;
  reduceColors?: boolean;
};

/**
 * Degrades an image to simulate low resolution
 * @param canvas - Source canvas
 * @param options - Degradation options
 * @returns Degraded canvas
 */
export async function degradeImage(
  canvas: HTMLCanvasElement,
  options: DegradeImageOptions = {},
): Promise<HTMLCanvasElement> {
  const {
    level = 5, // 1-100
    addJpegArtifacts = true,
    addBlur = true,
    reduceColors = false,
  } = options;

  // Recalibrated scale factor for 1-100 range
  // Level 1 = 98% (minimal), Level 100 = 5% (maximum)
  const scaleFactor = Math.max(0.05, 1 - level * 0.0093);

  // Step 1: Downscale
  const downscaled = downscaleCanvas(canvas, scaleFactor);

  // Step 2: Apply JPEG compression artifacts
  let result = downscaled;
  if (addJpegArtifacts) {
    // Quality: level 1 = 0.98, level 100 = 0.1
    const quality = Math.max(0.1, 1 - level * 0.0088);
    result = await applyJpegArtifacts(result, quality);
  }

  // Step 3: Apply blur (more conservative)
  if (addBlur) {
    // Blur radius: level 1 = 0.05px, level 100 = 3px
    const blurRadius = level * 0.03;
    result = applyBlur(result, blurRadius);
  }

  // Step 4: Reduce colors
  if (reduceColors) {
    // Color levels: level 1 = 256, level 100 = 8
    const colorLevels = Math.max(8, Math.floor(256 - level * 2.48));
    result = reduceColorDepth(result, colorLevels);
  }

  // Step 5: Upscale back to original size
  const upscaled = upscaleCanvas(result, canvas.width, canvas.height);

  return upscaled;
}

/**
 * Downscales a canvas
 * @param canvas - Source canvas
 * @param scale - Scale factor (0-1)
 * @returns Downscaled canvas
 */
function downscaleCanvas(
  canvas: HTMLCanvasElement,
  scale: number,
): HTMLCanvasElement {
  const newWidth = Math.max(1, Math.floor(canvas.width * scale));
  const newHeight = Math.max(1, Math.floor(canvas.height * scale));

  const result = document.createElement("canvas");
  result.width = newWidth;
  result.height = newHeight;
  const ctx = result.getContext("2d")!; // see header: `!` preserves unguarded-JS behavior

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(canvas, 0, 0, newWidth, newHeight);

  return result;
}

/**
 * Upscales a canvas
 * @param canvas - Source canvas
 * @param width - Target width
 * @param height - Target height
 * @returns Upscaled canvas
 */
function upscaleCanvas(
  canvas: HTMLCanvasElement,
  width: number,
  height: number,
): HTMLCanvasElement {
  const result = document.createElement("canvas");
  result.width = width;
  result.height = height;
  const ctx = result.getContext("2d")!; // see header: `!` preserves unguarded-JS behavior

  // Use nearest neighbor for pixelated effect
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(canvas, 0, 0, width, height);

  return result;
}

/**
 * Applies JPEG compression artifacts
 * @param canvas - Source canvas
 * @param quality - JPEG quality (0-1)
 * @returns Canvas with artifacts
 */
function applyJpegArtifacts(
  canvas: HTMLCanvasElement,
  quality: number,
): Promise<HTMLCanvasElement> {
  return new Promise<HTMLCanvasElement>((resolve) => {
    canvas.toBlob(
      (blob) => {
        // Object URL is revoked once the decode settles (matches the
        // loadImageElement pattern in shared/canvasUtils). A decode failure
        // still leaves the promise pending, as before.
        const url = URL.createObjectURL(blob!);
        const img = new Image();
        img.onload = () => {
          URL.revokeObjectURL(url);
          const result = document.createElement("canvas");
          result.width = canvas.width;
          result.height = canvas.height;
          const ctx = result.getContext("2d")!; // see header: `!` preserves unguarded-JS behavior
          ctx.drawImage(img, 0, 0);
          resolve(result);
        };
        img.onerror = () => {
          URL.revokeObjectURL(url);
        };
        // `blob!`: original JS passed a possibly-null blob straight to
        // createObjectURL and would throw; `!` preserves that.
        img.src = url;
      },
      "image/jpeg",
      quality,
    );
  });
}

/**
 * Applies blur effect
 * @param canvas - Source canvas
 * @param radius - Blur radius
 * @returns Blurred canvas
 */
function applyBlur(canvas: HTMLCanvasElement, radius: number): HTMLCanvasElement {
  if (radius < 0.5) return canvas;

  const result = document.createElement("canvas");
  result.width = canvas.width;
  result.height = canvas.height;
  const ctx = result.getContext("2d")!; // see header: `!` preserves unguarded-JS behavior

  ctx.filter = `blur(${radius}px)`;
  ctx.drawImage(canvas, 0, 0);

  return result;
}

/**
 * Reduces color depth
 * @param canvas - Source canvas
 * @param levels - Number of color levels per channel
 * @returns Color-reduced canvas
 */
function reduceColorDepth(
  canvas: HTMLCanvasElement,
  levels: number,
): HTMLCanvasElement {
  const result = document.createElement("canvas");
  result.width = canvas.width;
  result.height = canvas.height;
  const ctx = result.getContext("2d")!; // see header: `!` preserves unguarded-JS behavior

  ctx.drawImage(canvas, 0, 0);
  const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const data = imageData.data;

  // NOTE (latent bug preserved): levels === 1 would make step Infinity/NaN;
  // the only caller clamps levels >= 8, so this is unreachable in practice.
  const step = 255 / (levels - 1);

  for (let i = 0; i < data.length; i += 4) {
    // Values above 255 are clamped on write by Uint8ClampedArray, same as JS.
    data[i] = Math.round((data[i] ?? 0) / step) * step;
    data[i + 1] = Math.round((data[i + 1] ?? 0) / step) * step;
    data[i + 2] = Math.round((data[i + 2] ?? 0) / step) * step;
  }

  ctx.putImageData(imageData, 0, 0);
  return result;
}

/**
 * Creates a comparison between original and degraded
 * @param original - Original canvas
 * @param degraded - Degraded canvas
 * @param splitPosition - Split position (0-1)
 * @returns Comparison canvas
 */
export function createComparison(
  original: HTMLCanvasElement,
  degraded: HTMLCanvasElement,
  splitPosition = 0.5,
): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = original.width;
  canvas.height = original.height;
  const ctx = canvas.getContext("2d")!; // see header: `!` preserves unguarded-JS behavior

  const splitX = canvas.width * splitPosition;

  // Draw degraded (left side)
  ctx.drawImage(degraded, 0, 0);

  // Draw original (right side)
  ctx.save();
  ctx.beginPath();
  ctx.rect(splitX, 0, canvas.width - splitX, canvas.height);
  ctx.clip();
  ctx.drawImage(original, 0, 0);
  ctx.restore();

  // Draw split line
  ctx.strokeStyle = "#fff";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(splitX, 0);
  ctx.lineTo(splitX, canvas.height);
  ctx.stroke();

  return canvas;
}
