/**
 * Duotone image renderer.
 * Port of green_duotone.py — converts images to Pink x Green duotone.
 *
 * Uses Rec. 709 luminance formula with a contrast S-curve,
 * then maps normalized luminance to a two-color gradient.
 *
 * NOTE: ImageData / typed-array index reads use `?? 0`. The browser already
 * bounds-checks pixel indices, so the guard only satisfies noUncheckedIndexedAccess
 * and cannot change rendered output.
 */

/** Color triple as [r, g, b]; tuple typing keeps fixed-index reads non-undefined. */
type Rgb = readonly [number, number, number];

// Color presets matching the Python constants
const PRESETS: Record<
  "optimized" | "classic",
  { shadow: Rgb; highlight: Rgb }
> = {
  optimized: {
    shadow: [22, 80, 39], // #165027
    highlight: [249, 159, 210], // #F99FD2
  },
  classic: {
    shadow: [27, 96, 47], // #1b602f
    highlight: [247, 132, 197], // #f784c5
  },
};

/** One available duotone filter mode. */
export interface DuotoneFilter {
  id: string;
  label: string;
  classic: boolean;
  reverse: boolean;
}

/**
 * Available duotone filter modes.
 */
export const DUOTONE_FILTERS: DuotoneFilter[] = [
  { id: "original", label: "Original", classic: false, reverse: false },
  { id: "classic", label: "Classic", classic: true, reverse: false },
  { id: "reverse", label: "Reverse", classic: false, reverse: true },
  {
    id: "classic_reverse",
    label: "Classic & Reverse",
    classic: true,
    reverse: true,
  },
];

/** renderDuotone options (mirrors the JS destructured params + defaults). */
export interface RenderDuotoneOptions {
  /** Use the classic color preset. Default false. */
  classic?: boolean;
  /** Swap shadow and highlight colors. Default false. */
  reverse?: boolean;
}

/**
 * Loads an image from a source URL and returns it as an HTMLImageElement.
 * Sets crossOrigin for non-data URLs to avoid CORS taint issues.
 *
 * @param src Image source URL or data URL
 * @throws {Error} If image fails to load
 */
function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("Failed to load image."));
    if (src && !src.startsWith("data:")) {
      image.crossOrigin = "anonymous";
    }
    image.src = src;
  });
}

/**
 * Applies a contrast S-curve to a normalized luminance value.
 * Matches Python implementation: enhances contrast by darkening shadows and brightening highlights.
 * Formula: norm < 0.5 → pow(norm * 2, 1.8) / 2, else → 1 - pow((1 - norm) * 2, 1.8) / 2
 */
function contrastCurve(value: number): number {
  if (value < 0.5) {
    return Math.pow(value * 2, 1.8) / 2;
  }
  return 1 - Math.pow((1 - value) * 2, 1.8) / 2;
}

/**
 * Renders a duotone effect on a canvas.
 *
 * @param canvas Target canvas element (throws if null, matching the JS guard)
 * @param imageSrc Image source (data URL or path; throws if empty)
 * @param options classic/reverse color controls
 */
export async function renderDuotone(
  canvas: HTMLCanvasElement | null,
  imageSrc: string | null,
  { classic = false, reverse = false }: RenderDuotoneOptions = {},
): Promise<void> {
  if (!canvas) throw new Error("Canvas element is required");
  if (!imageSrc) throw new Error("Image source is required");

  const img = await loadImage(imageSrc);

  canvas.width = img.naturalWidth;
  canvas.height = img.naturalHeight;

  // NOTE (behavior freeze): original assumed a 2D context is always available.
  const ctx = canvas.getContext("2d")!;
  ctx.drawImage(img, 0, 0);

  const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const pixels = imageData.data; // Uint8ClampedArray [R,G,B,A, R,G,B,A, ...]

  // Select color preset
  const preset = classic ? PRESETS.classic : PRESETS.optimized;
  let shadow: Rgb = preset.shadow;
  let highlight: Rgb = preset.highlight;

  // Reverse swaps shadow and highlight
  if (reverse) {
    [shadow, highlight] = [highlight, shadow];
  }

  // --- Step 1: Calculate luminance for all pixels (Rec. 709) ---
  const totalPixels = canvas.width * canvas.height;
  const luminance = new Float32Array(totalPixels);

  let minL = Infinity;
  let maxL = -Infinity;

  for (let i = 0; i < totalPixels; i++) {
    const offset = i * 4;
    const l =
      0.2126 * (pixels[offset] ?? 0) +
      0.7152 * (pixels[offset + 1] ?? 0) +
      0.0722 * (pixels[offset + 2] ?? 0);
    luminance[i] = l;
    if (l < minL) minL = l;
    if (l > maxL) maxL = l;
  }

  // --- Step 2: Normalize and apply contrast curve ---
  const range = maxL - minL + 1e-6; // avoid division by zero (matching Python's 1e-6)

  for (let i = 0; i < totalPixels; i++) {
    luminance[i] = contrastCurve(((luminance[i] ?? 0) - minL) / range);
  }

  // --- Step 3: Map to duotone colors ---
  // Python: result = shadow + norm * (highlight - shadow)
  const dR = highlight[0] - shadow[0];
  const dG = highlight[1] - shadow[1];
  const dB = highlight[2] - shadow[2];

  for (let i = 0; i < totalPixels; i++) {
    const offset = i * 4;
    const n = luminance[i] ?? 0;
    pixels[offset] = Math.min(255, Math.max(0, shadow[0] + n * dR)); // R
    pixels[offset + 1] = Math.min(255, Math.max(0, shadow[1] + n * dG)); // G
    pixels[offset + 2] = Math.min(255, Math.max(0, shadow[2] + n * dB)); // B
    // Alpha channel (offset + 3) left unchanged
  }

  ctx.putImageData(imageData, 0, 0);
}
