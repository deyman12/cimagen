// Unit layer for the diff checker's comparison: the changed-pixel rule
// (largest channel difference strictly over the threshold), the summary
// statistics, the bounding region, and the visualization's dim/highlight
// painting. Decoding and scaling live in the hook and are covered by the
// browser suite.
import { describe, expect, it } from "vitest";

import {
  DIFF_HIGHLIGHT,
  computeDiff,
} from "../../src/features/image-diff-checker/lib/imageDiff.js";

// The unit environment is Node, which has no ImageData global; the lib only
// reads width/height/data and constructs one output, so a structural
// stand-in is the whole contract.
class ImageDataStandIn {
  data: Uint8ClampedArray;
  width: number;
  height: number;
  constructor(width: number, height: number) {
    this.width = width;
    this.height = height;
    this.data = new Uint8ClampedArray(width * height * 4);
  }
}
(globalThis as { ImageData?: unknown }).ImageData = ImageDataStandIn;

type Rgb = [number, number, number];

function makeImage(width: number, height: number, fill: Rgb): ImageData {
  const image = new ImageData(width, height);
  for (let index = 0; index < image.data.length; index += 4) {
    image.data[index] = fill[0];
    image.data[index + 1] = fill[1];
    image.data[index + 2] = fill[2];
    image.data[index + 3] = 255;
  }
  return image;
}

function setPixel(image: ImageData, x: number, y: number, color: Rgb): void {
  const index = (y * image.width + x) * 4;
  image.data[index] = color[0];
  image.data[index + 1] = color[1];
  image.data[index + 2] = color[2];
  image.data[index + 3] = 255;
}

function pixelAt(image: ImageData, x: number, y: number): Rgb {
  const index = (y * image.width + x) * 4;
  return [
    image.data[index] ?? 0,
    image.data[index + 1] ?? 0,
    image.data[index + 2] ?? 0,
  ];
}

const BASE: Rgb = [100, 200, 40];

describe("computeDiff", () => {
  it("reports no change for identical images and dims the base", () => {
    const result = computeDiff(makeImage(4, 4, BASE), makeImage(4, 4, BASE), 16);
    expect(result.stats.changedPixels).toBe(0);
    expect(result.stats.totalPixels).toBe(16);
    expect(result.stats.changedPercent).toBe(0);
    expect(result.stats.meanAbsoluteDifference).toBe(0);
    expect(result.stats.boundingBox).toBeNull();
    // 100/200/40 at the 0.35 dim factor.
    expect(pixelAt(result.imageData, 0, 0)).toEqual([35, 70, 14]);
  });

  it("counts one changed pixel, bounds it, and paints the highlight", () => {
    const after = makeImage(4, 4, BASE);
    setPixel(after, 2, 1, [244, 200, 40]); // red channel +144
    const result = computeDiff(makeImage(4, 4, BASE), after, 16);
    expect(result.stats.changedPixels).toBe(1);
    expect(result.stats.changedPercent).toBe(6.25);
    // (144 / 3) spread over 16 pixels.
    expect(result.stats.meanAbsoluteDifference).toBe(3);
    expect(result.stats.boundingBox).toEqual({
      x: 2,
      y: 1,
      width: 1,
      height: 1,
    });
    expect(pixelAt(result.imageData, 2, 1)).toEqual([
      DIFF_HIGHLIGHT.r,
      DIFF_HIGHLIGHT.g,
      DIFF_HIGHLIGHT.b,
    ]);
    expect(pixelAt(result.imageData, 0, 0)).toEqual([35, 70, 14]);
  });

  it("treats a difference equal to the threshold as unchanged", () => {
    const after = makeImage(2, 2, BASE);
    setPixel(after, 0, 0, [116, 200, 40]); // exactly +16 on red
    expect(computeDiff(makeImage(2, 2, BASE), after, 16).stats.changedPixels).toBe(0);
    setPixel(after, 0, 0, [117, 200, 40]); // +17 passes the threshold
    expect(computeDiff(makeImage(2, 2, BASE), after, 16).stats.changedPixels).toBe(1);
  });

  it("bounds a scattered change by its outermost pixels", () => {
    const after = makeImage(8, 6, BASE);
    setPixel(after, 1, 2, [255, 200, 40]);
    setPixel(after, 6, 4, [255, 200, 40]);
    const result = computeDiff(makeImage(8, 6, BASE), after, 16);
    expect(result.stats.boundingBox).toEqual({
      x: 1,
      y: 2,
      width: 6,
      height: 3,
    });
  });

  it("refuses images of different sizes", () => {
    expect(() =>
      computeDiff(makeImage(4, 4, BASE), makeImage(5, 4, BASE), 16),
    ).toThrow(/different sizes/);
  });
});
