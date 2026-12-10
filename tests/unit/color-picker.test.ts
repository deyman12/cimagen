// Unit layer for the color picker's sampling math: HEX/HSL conversion of
// known colours, and the neighbourhood average including its edge
// clamping. Pointer handling and the loupe are covered by the browser
// suite.
import { describe, expect, it } from "vitest";

import {
  formatHsl,
  formatRgb,
  rgbToHex,
  rgbToHsl,
  sampleArea,
} from "../../src/features/color-picker/lib/colorPicker.js";

// The unit environment is Node, which has no ImageData global; sampleArea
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

function makeImage(
  width: number,
  height: number,
  fill: (x: number, y: number) => [number, number, number],
): ImageData {
  const image = new ImageData(width, height);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const index = (y * width + x) * 4;
      const [r, g, b] = fill(x, y);
      image.data[index] = r;
      image.data[index + 1] = g;
      image.data[index + 2] = b;
      image.data[index + 3] = 255;
    }
  }
  return image;
}

describe("rgbToHex", () => {
  it("formats the primaries and pads single-digit channels", () => {
    expect(rgbToHex({ r: 255, g: 0, b: 0 })).toBe("#FF0000");
    expect(rgbToHex({ r: 0, g: 0, b: 255 })).toBe("#0000FF");
    expect(rgbToHex({ r: 5, g: 16, b: 255 })).toBe("#0510FF");
  });
});

describe("rgbToHsl", () => {
  it("converts the primaries", () => {
    expect(rgbToHsl({ r: 255, g: 0, b: 0 })).toEqual({ h: 0, s: 100, l: 50 });
    expect(rgbToHsl({ r: 0, g: 255, b: 0 })).toEqual({ h: 120, s: 100, l: 50 });
    expect(rgbToHsl({ r: 0, g: 0, b: 255 })).toEqual({ h: 240, s: 100, l: 50 });
  });

  it("gives greys zero saturation and hue", () => {
    expect(rgbToHsl({ r: 128, g: 128, b: 128 })).toEqual({
      h: 0,
      s: 0,
      l: 50,
    });
    expect(formatHsl({ r: 255, g: 0, b: 0 })).toBe("hsl(0, 100%, 50%)");
    expect(formatRgb({ r: 1, g: 2, b: 3 })).toBe("rgb(1, 2, 3)");
  });
});

describe("sampleArea", () => {
  // Red channel equals the x coordinate times ten; green and blue are flat.
  const image = makeImage(5, 5, (x) => [x * 10, 100, 200]);

  it("radius 0 reads exactly the named pixel", () => {
    expect(sampleArea(image, 2, 2, 0)).toEqual({ r: 20, g: 100, b: 200 });
  });

  it("averages the square around the point", () => {
    // x in 1..3 -> red 10, 20, 30 -> mean 20 on every row.
    expect(sampleArea(image, 2, 2, 1)).toEqual({ r: 20, g: 100, b: 200 });
    // x in 0..4 -> red 0..40 -> mean 20.
    expect(sampleArea(image, 2, 2, 2)).toEqual({ r: 20, g: 100, b: 200 });
  });

  it("clamps the square at the image edge instead of reading outside", () => {
    // At the corner with radius 1 the square is x/y in 0..1: red 0, 10.
    expect(sampleArea(image, 0, 0, 1)).toEqual({ r: 5, g: 100, b: 200 });
  });
});
