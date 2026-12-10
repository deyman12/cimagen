// Unit layer for the histogram computation: bin counts, channel means and
// spreads, and the end-bin clipping shares, all on a four-pixel image
// whose every figure is computable by hand. Chart painting is covered by
// the browser suite.
import { describe, expect, it } from "vitest";

import {
  computeHistogram,
  luminanceOf,
} from "../../src/features/image-histogram/lib/imageHistogram.js";

// The unit environment is Node, which has no ImageData global; the lib
// only reads width/height/data, so a structural stand-in is the contract.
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

function makeImage(pixels: Rgb[]): ImageData {
  const image = new ImageData(pixels.length, 1);
  pixels.forEach(([r, g, b], index) => {
    image.data[index * 4] = r;
    image.data[index * 4 + 1] = g;
    image.data[index * 4 + 2] = b;
    image.data[index * 4 + 3] = 255;
  });
  return image;
}

// Black, white, pure red, pure blue — one pixel each.
const IMAGE = makeImage([
  [0, 0, 0],
  [255, 255, 255],
  [255, 0, 0],
  [0, 0, 255],
]);

describe("luminanceOf", () => {
  it("applies the Rec. 601 weights", () => {
    expect(luminanceOf(255, 0, 0)).toBe(76);
    expect(luminanceOf(0, 255, 0)).toBe(150);
    expect(luminanceOf(0, 0, 255)).toBe(29);
    expect(luminanceOf(255, 255, 255)).toBe(255);
    expect(luminanceOf(0, 0, 0)).toBe(0);
  });
});

describe("computeHistogram", () => {
  it("counts the bins each channel actually holds", () => {
    const { bins, totalPixels } = computeHistogram(IMAGE);
    expect(totalPixels).toBe(4);
    expect(bins.red[0]).toBe(2);
    expect(bins.red[255]).toBe(2);
    expect(bins.luminance[0]).toBe(1);
    expect(bins.luminance[76]).toBe(1);
    expect(bins.luminance[29]).toBe(1);
    expect(bins.luminance[255]).toBe(1);
  });

  it("derives mean and spread per channel", () => {
    const { stats } = computeHistogram(IMAGE);
    // Red holds 0, 255, 255, 0.
    expect(stats.red.mean).toBe(127.5);
    expect(stats.red.standardDeviation).toBe(127.5);
    // Luminance holds 0, 255, 76, 29.
    expect(stats.luminance.mean).toBe(90);
  });

  it("reads clipping off the end bins", () => {
    const { stats } = computeHistogram(IMAGE);
    expect(stats.red.shadowClippingPercent).toBe(50);
    expect(stats.red.highlightClippingPercent).toBe(50);
    expect(stats.luminance.shadowClippingPercent).toBe(25);
    expect(stats.luminance.highlightClippingPercent).toBe(25);
    // Green holds 0 three times and 255 once.
    expect(stats.green.shadowClippingPercent).toBe(75);
    expect(stats.green.highlightClippingPercent).toBe(25);
  });

  it("reports a flat image as zero spread with one full bin", () => {
    const flat = computeHistogram(
      makeImage([
        [40, 40, 40],
        [40, 40, 40],
      ]),
    );
    expect(flat.stats.red.mean).toBe(40);
    expect(flat.stats.red.standardDeviation).toBe(0);
    expect(flat.bins.red[40]).toBe(2);
    expect(flat.stats.red.shadowClippingPercent).toBe(0);
  });
});
