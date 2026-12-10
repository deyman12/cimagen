/**
 * Photo filters: curated preset looks as per-pixel transforms.
 *
 * Each preset is one closed-form pixel function — no sliders per
 * channel (that is the image adjuster's job); the only continuous
 * control is intensity, which blends the preset's output back toward
 * the original pixel. The transform runs over an ImageData buffer, so
 * the preview and the export share one engine; only the buffer size
 * differs.
 *
 * The presets:
 * - `sepia` — the standard sepia matrix.
 * - `noir` — luminance pushed through a contrast curve around mid
 *   grey, so the result is a hard black and white.
 * - `vintage` — a partial sepia with slightly lifted blacks.
 * - `fade` — compressed range (lifted blacks, pulled whites) with a
 *   quarter of the colour removed.
 * - `warm` / `cool` — channel gains that shift the white balance.
 */

import { loadImageElement } from "../../../shared/lib/canvasUtils.js";

export interface PhotoFilterSettings {
  presetId: string;
  /** Blend toward the preset, 0..100 percent. */
  intensity: number;
}

export const DEFAULT_PHOTO_FILTER_SETTINGS: PhotoFilterSettings = {
  presetId: "sepia",
  intensity: 100,
};

export interface PhotoFilterPreset {
  id: string;
  label: string;
}

export const PHOTO_FILTER_PRESETS: PhotoFilterPreset[] = [
  { id: "sepia", label: "Sepia" },
  { id: "noir", label: "Noir" },
  { id: "vintage", label: "Vintage" },
  { id: "fade", label: "Fade" },
  { id: "warm", label: "Warm" },
  { id: "cool", label: "Cool" },
];

export function getPhotoFilterPreset(id: string): PhotoFilterPreset {
  return (
    PHOTO_FILTER_PRESETS.find((preset) => preset.id === id) ??
    (PHOTO_FILTER_PRESETS[0] as PhotoFilterPreset)
  );
}

const clamp255 = (value: number): number =>
  Math.min(255, Math.max(0, Math.round(value)));

/** Rec. 601 luminance, rounded. */
export function filterLuminance(r: number, g: number, b: number): number {
  return Math.round(0.299 * r + 0.587 * g + 0.114 * b);
}

function sepiaPixel(r: number, g: number, b: number): [number, number, number] {
  return [
    clamp255(0.393 * r + 0.769 * g + 0.189 * b),
    clamp255(0.349 * r + 0.686 * g + 0.168 * b),
    clamp255(0.272 * r + 0.534 * g + 0.131 * b),
  ];
}

function noirPixel(r: number, g: number, b: number): [number, number, number] {
  const grey = filterLuminance(r, g, b);
  const curved = clamp255(128 + (grey - 128) * 1.25);
  return [curved, curved, curved];
}

function mixTowardGrey(
  r: number,
  g: number,
  b: number,
  amount: number,
): [number, number, number] {
  const grey = filterLuminance(r, g, b);
  return [
    clamp255(r + (grey - r) * amount),
    clamp255(g + (grey - g) * amount),
    clamp255(b + (grey - b) * amount),
  ];
}

/** One preset's raw output for one pixel (before the intensity blend). */
export function presetPixel(
  presetId: string,
  r: number,
  g: number,
  b: number,
): [number, number, number] {
  switch (presetId) {
    case "noir":
      return noirPixel(r, g, b);
    case "vintage": {
      const [sr, sg, sb] = sepiaPixel(r, g, b);
      // 55% of the way to sepia, then the blacks lift a little.
      return [
        clamp255((r + (sr - r) * 0.55) * 0.94 + 8),
        clamp255((g + (sg - g) * 0.55) * 0.94 + 8),
        clamp255((b + (sb - b) * 0.55) * 0.94 + 8),
      ];
    }
    case "fade": {
      const [dr, dg, db] = mixTowardGrey(r, g, b, 0.25);
      return [
        clamp255(26 + dr * 0.8),
        clamp255(26 + dg * 0.8),
        clamp255(26 + db * 0.8),
      ];
    }
    case "warm":
      return [clamp255(r * 1.1), clamp255(g * 1.02), clamp255(b * 0.9)];
    case "cool":
      return [clamp255(r * 0.9), clamp255(g), clamp255(b * 1.12)];
    case "sepia":
    default:
      return sepiaPixel(r, g, b);
  }
}

/** One pixel under a preset at an intensity (0 = untouched, 100 = full). */
export function filterPixel(
  presetId: string,
  r: number,
  g: number,
  b: number,
  intensity: number,
): [number, number, number] {
  const t = Math.min(100, Math.max(0, intensity)) / 100;
  if (t === 0) return [r, g, b];
  const [fr, fg, fb] = presetPixel(presetId, r, g, b);
  if (t === 1) return [fr, fg, fb];
  return [
    clamp255(r + (fr - r) * t),
    clamp255(g + (fg - g) * t),
    clamp255(b + (fb - b) * t),
  ];
}

/** Apply a preset to a pixel buffer in place. */
export function applyPhotoFilter(
  data: Uint8ClampedArray,
  settings: PhotoFilterSettings,
): void {
  for (let i = 0; i < data.length; i += 4) {
    const [r, g, b] = filterPixel(
      settings.presetId,
      data[i] ?? 0,
      data[i + 1] ?? 0,
      data[i + 2] ?? 0,
      settings.intensity,
    );
    data[i] = r;
    data[i + 1] = g;
    data[i + 2] = b;
  }
}

/**
 * Render a preset into `canvas` at the image's natural size (or the
 * given max width, for the preview). Returns the size rendered.
 */
export async function renderPhotoFilter(
  canvas: HTMLCanvasElement,
  imageSrc: string,
  settings: PhotoFilterSettings,
  maxWidth = Infinity,
): Promise<{ width: number; height: number }> {
  const image = await loadImageElement(imageSrc);
  const scale = Math.min(1, maxWidth / image.naturalWidth);
  const width = Math.max(1, Math.round(image.naturalWidth * scale));
  const height = Math.max(1, Math.round(image.naturalHeight * scale));
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) throw new Error("Unable to acquire 2D canvas context.");
  context.drawImage(image, 0, 0, width, height);
  const imageData = context.getImageData(0, 0, width, height);
  applyPhotoFilter(imageData.data, settings);
  context.putImageData(imageData, 0, 0);
  return { width, height };
}
