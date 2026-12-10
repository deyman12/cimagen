/**
 * Screenshot beautifier renderer: one image placed on a styled backdrop.
 *
 * The backdrop is a solid colour or one of the gradient presets below —
 * every preset is a pair of stops from the app's own palette (the primary
 * scale and surface tones in src/index.css, plus the gradient pair the
 * background remover already ships). Layout and shadow math are pure
 * functions; only `renderScreenshot` touches the canvas.
 */

import { loadImageElement } from "../../../shared/lib/canvasUtils.js";

/** How the backdrop behind the screenshot is painted. */
export type BackdropMode = "solid" | "gradient";

/** One gradient preset, in display order. */
export interface BackdropGradient {
  id: string;
  label: string;
  from: string;
  to: string;
}

export const BACKDROP_GRADIENTS: BackdropGradient[] = [
  { id: "indigo", label: "Indigo", from: "#5c7cfa", to: "#364fc7" },
  { id: "mist", label: "Mist", from: "#eff6ff", to: "#dbeafe" },
  { id: "slate", label: "Slate", from: "#495057", to: "#212529" },
  { id: "paper", label: "Paper", from: "#f8f9fa", to: "#dee2e6" },
];

export function getBackdropGradient(id: string): BackdropGradient {
  // NOTE: `!` — the fallback is the first static preset, which always exists.
  return BACKDROP_GRADIENTS.find((preset) => preset.id === id) || BACKDROP_GRADIENTS[0]!;
}

export interface BeautifyOptions {
  backdropMode: BackdropMode;
  /** Solid backdrop colour (hex). */
  backdropColor: string;
  /** Gradient preset id (see BACKDROP_GRADIENTS). */
  gradientId: string;
  /** Space between the image and the canvas edge, in 1x pixels. */
  padding: number;
  /** Corner radius of the framed image, in 1x pixels. */
  radius: number;
  /** Shadow strength, 0 (none) to 100. */
  shadow: number;
  /** Output multiplier: 1 or 2. Preview renders pass a fitted fraction. */
  scale: number;
}

/** The output size for an image of `imageWidth` × `imageHeight`. */
export function beautifiedSize(
  imageWidth: number,
  imageHeight: number,
  options: Pick<BeautifyOptions, "padding" | "scale">,
): { width: number; height: number } {
  return {
    width: Math.round((imageWidth + options.padding * 2) * options.scale),
    height: Math.round((imageHeight + options.padding * 2) * options.scale),
  };
}

/** Canvas shadow parameters for a strength in 0..100, in 1x pixels. */
export function shadowMetrics(shadow: number): {
  blur: number;
  offsetY: number;
  alpha: number;
} {
  const strength = Math.min(100, Math.max(0, shadow));
  return {
    blur: strength * 0.8,
    offsetY: strength * 0.3,
    alpha: 0.1 + (strength / 100) * 0.3,
  };
}

/** Trace a rounded-rectangle path (the clip and the shadow share it). */
export function roundedRectPath(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
): void {
  const r = Math.min(radius, width / 2, height / 2);
  context.beginPath();
  context.moveTo(x + r, y);
  context.lineTo(x + width - r, y);
  context.arcTo(x + width, y, x + width, y + r, r);
  context.lineTo(x + width, y + height - r);
  context.arcTo(x + width, y + height, x + width - r, y + height, r);
  context.lineTo(x + r, y + height);
  context.arcTo(x, y + height, x, y + height - r, r);
  context.lineTo(x, y + r);
  context.arcTo(x, y, x + r, y, r);
  context.closePath();
}

/** Draw the beautified screenshot onto `canvas`, sized exactly to the plan. */
export async function renderScreenshot(
  canvas: HTMLCanvasElement,
  imageSrc: string,
  options: BeautifyOptions,
): Promise<void> {
  const image = await loadImageElement(imageSrc);
  const size = beautifiedSize(image.naturalWidth, image.naturalHeight, options);
  canvas.width = size.width;
  canvas.height = size.height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Unable to acquire 2D canvas context.");

  if (options.backdropMode === "gradient") {
    const preset = getBackdropGradient(options.gradientId);
    const gradient = context.createLinearGradient(0, 0, size.width, size.height);
    gradient.addColorStop(0, preset.from);
    gradient.addColorStop(1, preset.to);
    context.fillStyle = gradient;
  } else {
    context.fillStyle = options.backdropColor;
  }
  context.fillRect(0, 0, size.width, size.height);

  const scale = options.scale;
  const x = options.padding * scale;
  const y = options.padding * scale;
  const width = image.naturalWidth * scale;
  const height = image.naturalHeight * scale;
  const radius = options.radius * scale;

  if (options.shadow > 0) {
    const metrics = shadowMetrics(options.shadow);
    context.save();
    context.shadowColor = `rgba(15, 23, 42, ${metrics.alpha})`;
    context.shadowBlur = metrics.blur * scale;
    context.shadowOffsetY = metrics.offsetY * scale;
    roundedRectPath(context, x, y, width, height, radius);
    context.fillStyle = "#000000";
    context.fill();
    context.restore();
  }

  context.save();
  roundedRectPath(context, x, y, width, height, radius);
  context.clip();
  context.drawImage(image, x, y, width, height);
  context.restore();
}
