// Unit layer for the image splitter's pure geometry: the tile cutter and
// the filename builder. Rendering (canvas draws, ZIP bytes) stays covered
// by the Playwright browser suite; what must hold everywhere is that the
// tiles cover the source exactly, in reading order, for any size.
import { describe, expect, it } from "vitest";

import {
  SPLIT_PRESETS,
  computeTiles,
  tileFilename,
} from "../../src/features/image-splitter/lib/splitter.js";

describe("computeTiles", () => {
  it("covers the image exactly for a size that divides evenly", () => {
    const tiles = computeTiles(300, 200, 2, 3);
    expect(tiles).toHaveLength(6);
    expect(tiles[0]).toMatchObject({ x: 0, y: 0, width: 100, height: 100 });
    expect(tiles[5]).toMatchObject({ x: 200, y: 100, width: 100, height: 100 });
  });

  it("covers the image exactly when the size does not divide", () => {
    const tiles = computeTiles(101, 53, 3, 3);
    const totalArea = tiles.reduce((sum, t) => sum + t.width * t.height, 0);
    expect(totalArea).toBe(101 * 53);
    for (const tile of tiles) {
      expect(tile.width).toBeGreaterThan(0);
      expect(tile.height).toBeGreaterThan(0);
      expect(tile.x + tile.width).toBeLessThanOrEqual(101);
      expect(tile.y + tile.height).toBeLessThanOrEqual(53);
    }
    // The last column and row land exactly on the far edges.
    expect(Math.max(...tiles.map((t) => t.x + t.width))).toBe(101);
    expect(Math.max(...tiles.map((t) => t.y + t.height))).toBe(53);
  });

  it("returns tiles in reading order", () => {
    const tiles = computeTiles(90, 90, 2, 2);
    expect(tiles.map((t) => [t.row, t.col])).toEqual([
      [0, 0],
      [0, 1],
      [1, 0],
      [1, 1],
    ]);
    expect(tiles.map((t) => t.index)).toEqual([0, 1, 2, 3]);
  });

  it("a 1 x N split keeps full height and a N x 1 split keeps full width", () => {
    for (const tile of computeTiles(333, 77, 1, 3)) {
      expect(tile.height).toBe(77);
      expect(tile.y).toBe(0);
    }
    for (const tile of computeTiles(77, 333, 3, 1)) {
      expect(tile.width).toBe(77);
      expect(tile.x).toBe(0);
    }
  });
});

describe("tileFilename", () => {
  it("carries the preset and a zero-padded reading position", () => {
    const tiles = computeTiles(90, 90, 3, 3);
    expect(tileFilename("photo", "3x3", tiles[0]!)).toBe("photo_3x3_01");
    expect(tileFilename("photo", "3x3", tiles[8]!)).toBe("photo_3x3_09");
  });
});

describe("SPLIT_PRESETS", () => {
  it("has unique ids and positive dimensions", () => {
    const ids = new Set(SPLIT_PRESETS.map((preset) => preset.id));
    expect(ids.size).toBe(SPLIT_PRESETS.length);
    for (const preset of SPLIT_PRESETS) {
      expect(preset.rows).toBeGreaterThan(0);
      expect(preset.cols).toBeGreaterThan(0);
      expect(preset.id).toBe(`${preset.rows}x${preset.cols}`);
    }
  });
});
