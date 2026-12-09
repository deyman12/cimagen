/**
 * GIF maker: encode a queue of images as one animated GIF.
 *
 * The planning half is pure — output sizing, delay clamping, cover-crop
 * rectangles — and is what the unit layer pins. The encoding half draws
 * every frame at one shared size (the first frame's shape, cover-cropped)
 * and hands the pixels to `gifenc`, a small pure-JS encoder that only
 * loads inside this route.
 */

import { GIFEncoder, applyPalette, quantize } from "gifenc";
import { loadImageElement } from "../../../shared/lib/canvasUtils.js";

/** The most frames one GIF accepts. */
export const MAX_GIF_FRAMES = 30;

/** One selectable output size, in display order. */
export interface GifSizeOption {
  id: string;
  label: string;
  /** Long-edge cap in pixels; 0 keeps the first frame's own size. */
  maxEdge: number;
}

export const GIF_SIZE_OPTIONS: GifSizeOption[] = [
  { id: "original", label: "Original", maxEdge: 0 },
  { id: "480", label: "480px", maxEdge: 480 },
  { id: "320", label: "320px", maxEdge: 320 },
];

/** The fastest and slowest frame delays the settings allow, in ms. */
export const MIN_FRAME_DELAY_MS = 20;
export const MAX_FRAME_DELAY_MS = 5000;

/** Clamp a frame delay to the range the encoder settings advertise. */
export function clampFrameDelay(ms: number): number {
  if (!Number.isFinite(ms)) return 300;
  return Math.min(MAX_FRAME_DELAY_MS, Math.max(MIN_FRAME_DELAY_MS, Math.round(ms)));
}

/**
 * The output size for a GIF whose first frame is `srcW` × `srcH`: the
 * frame's own size, scaled down (never up) so its long edge fits
 * `maxEdge`. A `maxEdge` of 0, or one the frame already fits, keeps the
 * original size.
 */
export function gifOutputSize(
  srcW: number,
  srcH: number,
  maxEdge: number,
): { width: number; height: number } {
  const longEdge = Math.max(srcW, srcH);
  if (maxEdge <= 0 || longEdge <= maxEdge) return { width: srcW, height: srcH };
  const scale = maxEdge / longEdge;
  return {
    width: Math.max(1, Math.round(srcW * scale)),
    height: Math.max(1, Math.round(srcH * scale)),
  };
}

/** Source rectangle that center-crops `srcW` × `srcH` to fill `targetW` × `targetH`. */
export function coverCropRect(
  srcW: number,
  srcH: number,
  targetW: number,
  targetH: number,
): { sx: number; sy: number; sw: number; sh: number } {
  const scale = Math.max(targetW / srcW, targetH / srcH);
  const sw = targetW / scale;
  const sh = targetH / scale;
  return { sx: (srcW - sw) / 2, sy: (srcH - sh) / 2, sw, sh };
}

/** Draw one source image onto `canvas` at the shared output size. */
export async function drawGifFrame(
  canvas: HTMLCanvasElement,
  src: string,
  size: { width: number; height: number },
): Promise<void> {
  canvas.width = size.width;
  canvas.height = size.height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Unable to acquire 2D canvas context.");
  const image = await loadImageElement(src);
  const crop = coverCropRect(
    image.naturalWidth,
    image.naturalHeight,
    size.width,
    size.height,
  );
  context.drawImage(
    image,
    crop.sx,
    crop.sy,
    crop.sw,
    crop.sh,
    0,
    0,
    size.width,
    size.height,
  );
}

/** One frame's pixels, as the encoder consumes them. */
export interface GifFramePixels {
  data: Uint8ClampedArray;
  width: number;
  height: number;
}

/**
 * Encode frames as an animated GIF blob. Each frame gets its own
 * 256-color palette; `repeat` is written on the first frame only
 * (0 loops forever, -1 plays once).
 */
export async function encodeGif(
  frames: GifFramePixels[],
  delayMs: number,
  loop: boolean,
): Promise<Blob> {
  if (frames.length === 0) throw new Error("A GIF needs at least one frame.");
  const gif = GIFEncoder();
  const delay = clampFrameDelay(delayMs);
  frames.forEach((frame, index) => {
    const palette = quantize(frame.data, 256);
    const indexed = applyPalette(frame.data, palette);
    gif.writeFrame(indexed, frame.width, frame.height, {
      palette,
      delay,
      ...(index === 0 ? { first: true, repeat: loop ? 0 : -1 } : {}),
    });
  });
  gif.finish();
  return new Blob([new Uint8Array(gif.bytes())], { type: "image/gif" });
}
