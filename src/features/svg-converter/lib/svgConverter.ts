/**
 * Image to SVG converter — raster posterization + contour tracing (formerly
 * src/utils/svgConverter.js). The tracer's contour-retention floor became a
 * real parameter at B14 (`detailMinPoints`); everything else is unchanged.
 *
 * Pixel loops address indices strictly inside `i + 2 < data.length` style bounds,
 * so the `!` assertions below encode loop invariants the compiler cannot see
 * (noUncheckedIndexedAccess), not unchecked external input.
 */

export type SvgConvertMode = "logo" | "photo";

export type SvgConvertOptions = {
  mode?: SvgConvertMode;
  colors?: number;
  smoothing?: number;
  detail?: number;
  width?: number;
  height?: number;
  /**
   * Which box the document declares. On: the `width`/`height` fields, each
   * axis its own (an axis `usableSvgSize` refuses falls back to the source).
   * Off: the source's own pixel size, and both fields are ignored.
   *
   * This is not an aspect-ratio control, which is what its pre-EV-138 name
   * said it was. The emitted root carries no `preserveAspectRatio` attribute
   * in either state, so the renderer applies its default uniform fit —
   * measured in `.scratch/ev138-render.log`: a `viewBox="0 0 840 566"`
   * declared as `5000x700` paints 1040x700 centred in that box, never a
   * stretched 5000x700. Emitting `preserveAspectRatio="none"` is what
   * produces a stretch, and nothing in the product emits it.
   */
  fitToWidthHeight?: boolean;
};

type ColorLayer = {
  color: string;
  data: Uint8ClampedArray;
  width: number;
  height: number;
};

type Point = [number, number];

/**
 * A declared size a renderer can draw: finite and at least one pixel. A typed
 * degenerate value (`-5`, `5e-10`) reaches this and falls back to the source
 * dimension — the same size an off `fitToWidthHeight` already emits. An
 * emptied field no longer reaches it as `Number("") === 0`: the shared number
 * control commits nothing for an unparseable draft, so the state keeps the last
 * real size.
 */
export function usableSvgSize(value: number, fallback: number): number {
  return Number.isFinite(value) && value >= 1 ? value : fallback;
}

/**
 * Detail → the shortest traced contour the tracer keeps, in contour points
 * (roughly pixels). The UI slider runs 1..10 and defaults to `10`, which
 * reproduces the historical floor (`length > 2`) exactly — full detail is the
 * pre-B14 artifact — and each step down doubles the floor
 * (`2^(11 − detail)`, so 9→4 … 1→1024) — geometric because contour sizes in a
 * posterized image are geometric. Out-of-range and non-finite values are
 * clamped into that envelope rather than trusted.
 */
export function detailMinPoints(detail: number): number {
  const level = Number.isFinite(detail)
    ? Math.min(10, Math.max(1, Math.round(detail)))
    : 10;
  return level >= 10 ? 2 : Math.pow(2, 11 - level);
}

export function convertToSvg(
  canvas: HTMLCanvasElement,
  options: SvgConvertOptions = {},
): string {
  const {
    mode = "logo",
    colors = 8,
    smoothing = 2,
    detail = 10,
    width = canvas.width,
    height = canvas.height,
    fitToWidthHeight = true,
  } = options;

  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Unable to acquire 2D canvas context");
  }
  const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);

  // Posterize image
  const posterized = posterizeImage(imageData, colors, mode);

  // Extract color layers
  const colorLayers = extractColorLayers(posterized, colors);

  // Generate SVG paths for each color
  const paths = colorLayers.map((layer) => {
    const path = tracePath(layer, smoothing, detail);
    return { color: layer.color, path };
  });

  // Build SVG
  const svgWidth = fitToWidthHeight
    ? usableSvgSize(width, canvas.width)
    : canvas.width;
  const svgHeight = fitToWidthHeight
    ? usableSvgSize(height, canvas.height)
    : canvas.height;

  let svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${canvas.width} ${canvas.height}" width="${svgWidth}" height="${svgHeight}">`;

  for (const { color, path } of paths) {
    if (path) {
      svg += `<path fill="${color}" d="${path}"/>`;
    }
  }

  svg += "</svg>";

  return svg;
}

function posterizeImage(
  imageData: ImageData,
  colors: number,
  mode: SvgConvertMode,
): ImageData {
  const data = new Uint8ClampedArray(imageData.data);
  const levels = mode === "logo" ? colors : Math.max(colors, 16);
  const step = 255 / (levels - 1);

  for (let i = 0; i < data.length; i += 4) {
    data[i] = Math.round((data[i] ?? 0) / step) * step;
    data[i + 1] = Math.round((data[i + 1] ?? 0) / step) * step;
    data[i + 2] = Math.round((data[i + 2] ?? 0) / step) * step;
  }

  return new ImageData(data, imageData.width, imageData.height);
}

function extractColorLayers(
  imageData: ImageData,
  maxColors: number,
): ColorLayer[] {
  const colorMap = new Map<string, number>();
  const data = imageData.data;

  // Count colors
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i] ?? 0;
    const g = data[i + 1] ?? 0;
    const b = data[i + 2] ?? 0;
    const a = data[i + 3] ?? 0;

    if (a < 128) continue; // Skip transparent pixels

    const key = `${r},${g},${b}`;
    colorMap.set(key, (colorMap.get(key) || 0) + 1);
  }

  // Sort by frequency and take top colors
  const sortedColors = Array.from(colorMap.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, maxColors);

  // Create layers
  return sortedColors.map(([colorKey]) => {
    const [r = 0, g = 0, b = 0] = colorKey.split(",").map(Number);
    const layer = new Uint8ClampedArray(imageData.width * imageData.height);

    for (let i = 0, j = 0; i < data.length; i += 4, j++) {
      if (
        data[i] === r &&
        data[i + 1] === g &&
        data[i + 2] === b &&
        (data[i + 3] ?? 0) >= 128
      ) {
        layer[j] = 1;
      }
    }

    return {
      color: `rgb(${r},${g},${b})`,
      data: layer,
      width: imageData.width,
      height: imageData.height,
    };
  });
}

function tracePath(layer: ColorLayer, smoothing: number, detail: number): string {
  const { data, width, height } = layer;
  const paths: string[] = [];
  const visited = new Uint8Array(data.length);
  const minContourPoints = detailMinPoints(detail);

  // Find contours
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = y * width + x;
      if (data[idx] && !visited[idx]) {
        const contour = traceContour(data, visited, width, height, x, y);
        if (contour.length > minContourPoints) {
          paths.push(contourToPath(contour, smoothing));
        }
      }
    }
  }

  return paths.join(" ");
}

function traceContour(
  data: Uint8ClampedArray,
  visited: Uint8Array,
  width: number,
  height: number,
  startX: number,
  startY: number,
): Point[] {
  const contour: Point[] = [];
  const directions: Point[] = [
    [1, 0],
    [1, 1],
    [0, 1],
    [-1, 1],
    [-1, 0],
    [-1, -1],
    [0, -1],
    [1, -1],
  ];

  let x = startX;
  let y = startY;
  let dir = 0;

  do {
    const idx = y * width + x;
    visited[idx] = 1;
    contour.push([x, y]);

    let found = false;
    for (let i = 0; i < 8; i++) {
      const newDir = (dir + i) % 8;
      const [dx = 0, dy = 0] = directions[newDir] ?? [];
      const nx = x + dx;
      const ny = y + dy;

      if (nx >= 0 && nx < width && ny >= 0 && ny < height) {
        const nidx = ny * width + nx;
        if (data[nidx] && !visited[nidx]) {
          x = nx;
          y = ny;
          dir = newDir;
          found = true;
          break;
        }
      }
    }

    if (!found) break;
  } while (x !== startX || y !== startY);

  return contour;
}

function contourToPath(contour: Point[], smoothing: number): string {
  if (contour.length === 0) return "";

  // Simplify contour
  const simplified = simplifyPath(contour, smoothing);

  if (simplified.length < 2) return "";

  let path = `M${simplified[0]?.[0]},${simplified[0]?.[1]}`;

  for (let i = 1; i < simplified.length; i++) {
    path += ` L${simplified[i]?.[0]},${simplified[i]?.[1]}`;
  }

  path += " Z";
  return path;
}

/** Douglas-Peucker path simplification. */
function simplifyPath(points: Point[], tolerance: number): Point[] {
  if (points.length <= 2) return points;

  const sqTolerance = tolerance * tolerance;

  // Find point with maximum distance
  let maxDist = 0;
  let maxIndex = 0;

  const first = points[0] as Point;
  const last = points[points.length - 1] as Point;

  for (let i = 1; i < points.length - 1; i++) {
    const dist = perpendicularDistanceSq(points[i] as Point, first, last);
    if (dist > maxDist) {
      maxDist = dist;
      maxIndex = i;
    }
  }

  // If max distance is greater than tolerance, recursively simplify
  if (maxDist > sqTolerance) {
    const left = simplifyPath(points.slice(0, maxIndex + 1), tolerance);
    const right = simplifyPath(points.slice(maxIndex), tolerance);
    return left.slice(0, -1).concat(right);
  }

  return [first, last];
}

/** Squared perpendicular distance from a point to a segment. */
function perpendicularDistanceSq(
  point: Point,
  lineStart: Point,
  lineEnd: Point,
): number {
  const dx = lineEnd[0] - lineStart[0];
  const dy = lineEnd[1] - lineStart[1];

  if (dx === 0 && dy === 0) {
    const pdx = point[0] - lineStart[0];
    const pdy = point[1] - lineStart[1];
    return pdx * pdx + pdy * pdy;
  }

  const t =
    ((point[0] - lineStart[0]) * dx + (point[1] - lineStart[1]) * dy) /
    (dx * dx + dy * dy);
  const clampedT = Math.max(0, Math.min(1, t));

  const projX = lineStart[0] + clampedT * dx;
  const projY = lineStart[1] + clampedT * dy;

  const pdx = point[0] - projX;
  const pdy = point[1] - projY;

  return pdx * pdx + pdy * pdy;
}
