/**
 * Canvas helpers (formerly src/utils/canvasUtils.js — behavior unchanged except
 * that a null 2D context now throws an explicit Error instead of a TypeError).
 */

/** Anything sourceToCanvas accepts. */
export type ImageSource =
  | string
  | Blob
  | HTMLCanvasElement
  | OffscreenCanvas
  | ImageData
  | HTMLImageElement
  | ImageBitmap;

/**
 * A debounced render's right to write. The scheduling effect owns one per attempt and
 * revokes it in its own cleanup, so a render the user superseded while the previous one
 * was still awaiting its decode neither clears the busy flag (which would re-enable an
 * export button pointing at a stale canvas — PG-35) nor paints over the newer frame.
 */
export type RenderTicket = { active: boolean };

export function createCanvas(width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.floor(width));
  canvas.height = Math.max(1, Math.floor(height));
  return canvas;
}

function getContext2d(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Unable to acquire 2D canvas context");
  }
  return ctx;
}

export function cloneCanvas(
  source: HTMLCanvasElement | OffscreenCanvas,
): HTMLCanvasElement {
  const canvas = createCanvas(source.width, source.height);
  const ctx = getContext2d(canvas);
  ctx.drawImage(source, 0, 0);
  return canvas;
}

export function imageDataToCanvas(imageData: ImageData): HTMLCanvasElement {
  const canvas = createCanvas(imageData.width, imageData.height);
  const ctx = getContext2d(canvas);
  ctx.putImageData(imageData, 0, 0);
  return canvas;
}

/** Loads a URL string or Blob (via temporary ObjectURL) into an <img>. */
export function loadImageElement(source: string | Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    let objectUrl: string | null = null;

    image.onload = () => {
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
      }
      resolve(image);
    };

    image.onerror = () => {
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
      }
      reject(new Error("Unable to load image source"));
    };

    if (typeof source === "string") {
      image.crossOrigin = "anonymous";
      image.src = source;
      return;
    }

    if (source instanceof Blob) {
      objectUrl = URL.createObjectURL(source);
      image.src = objectUrl;
      return;
    }

    reject(new Error("Unsupported image source"));
  });
}

export async function sourceToCanvas(source: ImageSource): Promise<HTMLCanvasElement> {
  if (!source) {
    throw new Error("Image source is required");
  }

  if (
    typeof HTMLCanvasElement !== "undefined" &&
    source instanceof HTMLCanvasElement
  ) {
    return cloneCanvas(source);
  }

  if (
    typeof OffscreenCanvas !== "undefined" &&
    source instanceof OffscreenCanvas
  ) {
    const canvas = createCanvas(source.width, source.height);
    const ctx = getContext2d(canvas);
    ctx.drawImage(source, 0, 0);
    return canvas;
  }

  if (typeof ImageData !== "undefined" && source instanceof ImageData) {
    return imageDataToCanvas(source);
  }

  if (
    typeof HTMLImageElement !== "undefined" &&
    source instanceof HTMLImageElement
  ) {
    const canvas = createCanvas(
      source.naturalWidth || source.width,
      source.naturalHeight || source.height,
    );
    const ctx = getContext2d(canvas);
    ctx.drawImage(source, 0, 0);
    return canvas;
  }

  if (typeof ImageBitmap !== "undefined" && source instanceof ImageBitmap) {
    const canvas = createCanvas(source.width, source.height);
    const ctx = getContext2d(canvas);
    ctx.drawImage(source, 0, 0);
    return canvas;
  }

  // Every canvas-like ImageSource arm is handled above; the remaining arms are
  // string | Blob, which loadImageElement accepts (cast needed because the
  // runtime `typeof X !== "undefined"` guards above prevent control-flow narrowing).
  const image = await loadImageElement(source as string | Blob);
  const canvas = createCanvas(
    image.naturalWidth || image.width,
    image.naturalHeight || image.height,
  );
  const ctx = getContext2d(canvas);
  ctx.drawImage(image, 0, 0);
  return canvas;
}

export function getAspectFitScale(
  width: number,
  height: number,
  maxWidth: number,
  maxHeight: number,
): number {
  const widthScale = maxWidth / width;
  const heightScale = maxHeight / height;
  return Math.min(widthScale, heightScale);
}

export type ResampleOptions = {
  /** Default `true`. */
  smoothing?: boolean;
  /** Default `"high"`. */
  quality?: ImageSmoothingQuality;
};

/**
 * Draw `source` into a fresh canvas of exactly `width` x `height` — the one
 * whole-image resample in the repo. Sizes are rounded, not floored: a
 * requested `199.6` is the size the caller asked for, and a 1 px shortfall
 * would silently break an advertised preset.
 *
 * Deliberately *not* here: the advanced cropper's draw, which scales a
 * source through a clipped shape with a cover-fit and a zoom offset — the
 * sizing and the crop transform are one call. Folding that onto this helper
 * would be a rewrite of shipped crop math, not a re-use of it.
 */
export function resampleToSize(
  source: HTMLCanvasElement,
  width: number,
  height: number,
  options: ResampleOptions = {},
): HTMLCanvasElement {
  const canvas = createCanvas(Math.round(width), Math.round(height));
  const ctx = getContext2d(canvas);
  ctx.imageSmoothingEnabled = options.smoothing ?? true;
  ctx.imageSmoothingQuality = options.quality ?? "high";
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
  return canvas;
}
