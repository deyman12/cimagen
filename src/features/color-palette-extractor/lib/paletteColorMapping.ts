import type { PaletteSwatch } from "../../../shared/workers/protocol.js";
import { colorDistance } from "./paletteHelpers.js";
import type { SampledPixel } from "./paletteExtraction.js";

export type OverlayHotspot = { nx: number; ny: number; weight: number };

export type OverlayBounds = {
  x: number;
  y: number;
  width: number;
  height: number;
};

export type OverlayRegion = {
  bounds: OverlayBounds | null;
  hotspots: OverlayHotspot[];
};

type GridBucket = { count: number; nx: number; ny: number };

function chooseRepresentativeHotspots(
  points: SampledPixel[],
  maxHotspots = 8,
): OverlayHotspot[] {
  if (!points.length) {
    return [];
  }

  const grid = new Map<string, GridBucket>();

  points.forEach((point) => {
    const bucketX = Math.min(7, Math.max(0, Math.floor(point.nx * 8)));
    const bucketY = Math.min(7, Math.max(0, Math.floor(point.ny * 8)));
    const key = `${bucketX}-${bucketY}`;
    let bucket = grid.get(key);
    if (!bucket) {
      bucket = { count: 0, nx: 0, ny: 0 };
      grid.set(key, bucket);
    }

    bucket.count += 1;
    bucket.nx += point.nx;
    bucket.ny += point.ny;
  });

  return [...grid.values()]
    .sort((left, right) => right.count - left.count)
    .slice(0, maxHotspots)
    .map((bucket) => ({
      nx: bucket.nx / bucket.count,
      ny: bucket.ny / bucket.count,
      weight: bucket.count,
    }));
}

export function buildPaletteOverlayMap(
  sampledPixels: SampledPixel[],
  palette: PaletteSwatch[],
): OverlayRegion[] {
  const grouped: SampledPixel[][] = palette.map(() => []);

  sampledPixels.forEach((pixel) => {
    let bestIndex = 0;
    let bestDistance = Number.POSITIVE_INFINITY;

    palette.forEach((color, colorIndex) => {
      const distance = colorDistance(pixel, color.rgb);
      if (distance < bestDistance) {
        bestDistance = distance;
        bestIndex = colorIndex;
      }
    });

    // bestIndex is always within [0, palette.length) once a color matched,
    // so the guard only satisfies noUncheckedIndexedAccess (behavior unchanged).
    const group = grouped[bestIndex];
    if (group) {
      group.push(pixel);
    }
  });

  return grouped.map((points) => {
    if (!points.length) {
      return {
        bounds: null,
        hotspots: [],
      };
    }

    let minX = 1;
    let minY = 1;
    let maxX = 0;
    let maxY = 0;

    points.forEach((point) => {
      minX = Math.min(minX, point.nx);
      minY = Math.min(minY, point.ny);
      maxX = Math.max(maxX, point.nx);
      maxY = Math.max(maxY, point.ny);
    });

    return {
      bounds: {
        x: minX,
        y: minY,
        width: Math.max(0.08, maxX - minX),
        height: Math.max(0.08, maxY - minY),
      },
      hotspots: chooseRepresentativeHotspots(points),
    };
  });
}
