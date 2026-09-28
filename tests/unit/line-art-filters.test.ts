// C2 unit layer: the line-art filter primitives are pure Float32Array/Uint8Array
// kernels. The full edge-detection pipeline (canvas acquisition, rendering)
// stays in the browser suite.
import { describe, expect, it } from "vitest";

import {
  autoContrast,
  boxBlur,
  cleanupSpecks,
  dilate,
  erode,
  hysteresisThreshold,
  imageDataToGray,
  normalizeMap,
  runLaplacian,
  runSobel,
  sharpen,
} from "../../src/features/image-to-line-art/lib/lineArtFilters.js";

const ALPHA = 255; // gray values are premultiplied by the raw alpha byte

function makeImageData(rgba: number[], width: number, height: number): ImageData {
  return {
    data: new Uint8ClampedArray(rgba),
    width,
    height,
  } as unknown as ImageData;
}

describe("imageDataToGray", () => {
  it("converts luminance and premultiplies by the alpha byte", () => {
    const gray = imageDataToGray(
      makeImageData([100, 100, 100, ALPHA], 1, 1),
      1,
      1,
    );
    expect(gray[0]).toBeCloseTo(100 * 255, 3);
  });

  it("fully transparent pixels collapse to zero", () => {
    const gray = imageDataToGray(makeImageData([255, 255, 255, 0], 1, 1), 1, 1);
    expect(gray[0]).toBe(0);
  });

  it("applies brightness and contrast around the 128 pivot", () => {
    // luminance 100, brightness 1: 128 + (100-128)*2 = 72
    const gray = imageDataToGray(makeImageData([100, 100, 100, ALPHA], 1, 1), 1, 2);
    expect(gray[0]).toBeCloseTo(72 * 255, 3);
  });
});

describe("boxBlur", () => {
  it("returns the exact input array for non-positive radius", () => {
    const values = new Float32Array([1, 2, 3]);
    expect(boxBlur(values, 3, 1, 0)).toBe(values);
  });

  it("keeps a uniform field uniform", () => {
    const values = new Float32Array(9).fill(7);
    const blurred = boxBlur(values, 3, 3, 1);
    blurred.forEach((value) => expect(value).toBeCloseTo(7, 5));
  });

  it("smooths an isolated spike (clamped-edge box average)", () => {
    const values = new Float32Array(9);
    values[4] = 81; // 3x3 with a single bright center
    const blurred = boxBlur(values, 3, 3, 1);
    // Edge clamping replicates border pixels, so every sample window of this
    // 3x3 sees the spike exactly once: 81/9 everywhere.
    blurred.forEach((value) => expect(value).toBeCloseTo(9, 5));
  });
});

describe("sharpen / autoContrast / normalizeMap identities", () => {
  it("short-circuits sharpen at zero amount", () => {
    const values = new Float32Array([10, 200, 300]);
    expect(sharpen(values, 3, 1, 0)).toBe(values);
  });

  it("short-circuits autoContrast on a flat map", () => {
    const values = new Float32Array([42, 42, 42]);
    expect(autoContrast(values)).toBe(values);
  });

  it("stretches autoContrast to the full 0..255 span", () => {
    const stretched = autoContrast(new Float32Array([10, 15, 20]));
    expect(Array.from(stretched)).toEqual([0, 127.5, 255]);
  });

  it("short-circuits normalizeMap on an all-zero map", () => {
    const values = new Float32Array(4);
    expect(normalizeMap(values, 1)).toBe(values);
  });

  it("scales normalizeMap so the max hits 255 * strength", () => {
    const normalized = normalizeMap(new Float32Array([0, 100, 200]), 0.5);
    expect(normalized[2]).toBeCloseTo(127.5, 5);
    expect(normalized[1]).toBeCloseTo(63.75, 5);
  });
});

describe("edge detectors", () => {
  it("see nothing in a flat field (sobel)", () => {
    const flat = new Float32Array(9).fill(50);
    const edges = runSobel(flat, 3, 3);
    edges.forEach((value) => expect(value).toBe(0));
  });

  it("marks a step edge (sobel)", () => {
    // 3x3: left column dark, right columns bright. Only the interior pixel
    // (index 4) is visited by the kernel; borders stay 0 by construction.
    const values = new Float32Array([0, 100, 100, 0, 100, 100, 0, 100, 100]);
    const edges = runSobel(values, 3, 3);
    expect(edges[4]).toBeGreaterThan(0);
    expect(edges[0]).toBe(0);
  });

  it("respond to a lone bright pixel (laplacian)", () => {
    const flat = new Float32Array(9).fill(30);
    runLaplacian(flat, 3, 3).forEach((value) => expect(value).toBe(0));

    const spike = new Float32Array(9);
    spike[4] = 100;
    const edges = runLaplacian(spike, 3, 3);
    expect(edges[4]).toBe(800); // 8 * center - 8 dark neighbors
  });
});

describe("hysteresisThreshold", () => {
  it("keeps only strong pixels when weak neighbors are below the low bound", () => {
    const out = hysteresisThreshold(new Float32Array([10, 200, 10]), 3, 1, 100, 150);
    expect(Array.from(out)).toEqual([0, 255, 0]);
  });

  it("grows strong seeds through weak-but-above-low neighbors", () => {
    const out = hysteresisThreshold(new Float32Array([120, 200, 120]), 3, 1, 100, 150);
    expect(Array.from(out)).toEqual([255, 255, 255]);
  });
});

describe("morphology", () => {
  it("dilate spreads a mark to its neighbors", () => {
    const binary = new Uint8Array([0, 255, 0]);
    expect(Array.from(dilate(binary, 3, 1, 1))).toEqual([255, 255, 255]);
  });

  it("erode shrinks a full 3x3 block to its center", () => {
    const binary = new Uint8Array(9).fill(255);
    expect(Array.from(erode(binary, 3, 3, 1))).toEqual([
      0, 0, 0, 0, 255, 0, 0, 0, 0,
    ]);
  });

  it("cleanupSpecks is identity at level 0 and drops isolated dots", () => {
    const binary = new Uint8Array(9);
    expect(cleanupSpecks(binary, 3, 3, 0)).toBe(binary);

    const dot = new Uint8Array(9);
    dot[4] = 255;
    expect(Array.from(cleanupSpecks(dot, 3, 3, 1))).toEqual(new Array(9).fill(0));
  });

  it("cleanupSpecks keeps 2x2 blobs (every pixel has 3+ neighbors)", () => {
    const blob = new Uint8Array([0, 0, 0, 0, 255, 255, 0, 255, 255]);
    expect(Array.from(cleanupSpecks(blob, 3, 3, 1))).toEqual(Array.from(blob));
  });
});
