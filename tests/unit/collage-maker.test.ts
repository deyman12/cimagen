// Unit layer for the collage maker's pure planning: grid shapes per
// count and layout, cover-crop rectangles, and the output size formula.
// Pixel work is covered by the browser suite.
import { describe, expect, it } from "vitest";

import {
  collageSize,
  coverCrop,
  planCollage,
} from "../../src/features/collage-maker/lib/collageRenderer.js";

describe("planCollage", () => {
  it("plans the grid as square as possible", () => {
    expect(planCollage(1, "grid")).toEqual({ rows: 1, cols: 1 });
    expect(planCollage(2, "grid")).toEqual({ rows: 1, cols: 2 });
    expect(planCollage(3, "grid")).toEqual({ rows: 2, cols: 2 });
    expect(planCollage(4, "grid")).toEqual({ rows: 2, cols: 2 });
    expect(planCollage(5, "grid")).toEqual({ rows: 2, cols: 3 });
    expect(planCollage(9, "grid")).toEqual({ rows: 3, cols: 3 });
  });

  it("plans rows and columns as straight lines", () => {
    expect(planCollage(4, "row")).toEqual({ rows: 1, cols: 4 });
    expect(planCollage(4, "column")).toEqual({ rows: 4, cols: 1 });
  });

  it("plans nothing for no images", () => {
    expect(planCollage(0, "grid")).toEqual({ rows: 0, cols: 0 });
  });
});

describe("coverCrop", () => {
  it("crops a landscape source on the x axis for a square cell", () => {
    const crop = coverCrop(200, 100, 50, 50);
    expect(crop).toEqual({ sx: 50, sy: 0, sw: 100, sh: 100 });
  });

  it("crops a portrait source on the y axis for a square cell", () => {
    const crop = coverCrop(100, 200, 50, 50);
    expect(crop).toEqual({ sx: 0, sy: 50, sw: 100, sh: 100 });
  });

  it("keeps the whole frame when the aspects already match", () => {
    const crop = coverCrop(100, 100, 40, 40);
    expect(crop).toEqual({ sx: 0, sy: 0, sw: 100, sh: 100 });
  });
});

describe("collageSize", () => {
  it("adds the gap around and between cells", () => {
    // 3 images in a grid: 2 x 2 cells of 600 with a 12px gap.
    expect(
      collageSize(3, { layout: "grid", gap: 12, background: "#000", cellSize: 600 }),
    ).toEqual({ width: 1236, height: 1236 });
    // The same three in a row: 3 cells wide, 1 tall.
    expect(
      collageSize(3, { layout: "row", gap: 12, background: "#000", cellSize: 600 }),
    ).toEqual({ width: 1848, height: 624 });
  });
});
