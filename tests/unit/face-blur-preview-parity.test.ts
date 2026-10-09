import { join } from "node:path";

import { describe, expect, it } from "vitest";

/**
 * Roadmap 05 — face-blur preview↔export parity (owner Area 3, follow-up to
 * Q5-8 re-dogfooding).
 *
 * The owner reported the preview and the downloaded PNG disagree. Reproduction
 * (`reports` / a Playwright measure) showed the control is NOT inverted — both
 * paths blur monotonically with strength — but the interactive preview runs on
 * a canvas downscaled to `PREVIEW_MAX_DIMENSION` while the export runs on the
 * full source, and the blur/pixelate/feather radii are absolute source pixels.
 * Applied unchanged to the smaller preview they over-blur relative to the
 * download, so the preview stopped being a faithful miniature of the file.
 *
 * The fix is a single `pixelScale` multiplier on the absolute-pixel parameters.
 * These pure helpers are the lock: at `scale === 1` (the export, and any preview
 * that already fits) they return the untouched full-resolution mapping, so the
 * export path is byte-for-byte what Q5-5 pinned; below 1 they shrink every
 * spatial radius by the same factor and, critically, keep strength monotonic so
 * no refactor can quietly re-introduce an inversion under the cover of scaling.
 *
 * The rendered half of the proof — that a downscaled preview now matches the
 * download — lives at the real surface in `tests/tools/face-blur.spec.ts`,
 * because a Canvas blur cannot run in the node unit environment.
 */

const MODULE = join(
  __dirname,
  "..",
  "..",
  "src",
  "features",
  "face-blur",
  "lib",
  "faceBlurCanvas.ts",
).replace(/\\/g, "/");

type Helpers = {
  blurRadiusPx: (s: number | undefined) => number;
  pixelateBlockSizePx: (s: number | undefined) => number;
  resolvePixelScale: (s: number | undefined) => number;
  appliedBlurRadiusPx: (s: number | undefined, scale: number | undefined) => number;
  appliedPixelateBlockPx: (s: number | undefined, scale: number | undefined) => number;
  appliedFeatherPx: (f: number | undefined, scale: number | undefined) => number;
};

const load = async (): Promise<Helpers> => {
  const mod = await import(MODULE);
  return {
    blurRadiusPx: mod.blurRadiusPx,
    pixelateBlockSizePx: mod.pixelateBlockSizePx,
    resolvePixelScale: mod.resolvePixelScale,
    appliedBlurRadiusPx: mod.appliedBlurRadiusPx,
    appliedPixelateBlockPx: mod.appliedPixelateBlockPx,
    appliedFeatherPx: mod.appliedFeatherPx,
  };
};

const STRENGTHS = [4, 8, 12, 18, 24, 30, 36];

describe("resolvePixelScale", () => {
  it("defaults a missing or non-finite factor to the export scale", async () => {
    const { resolvePixelScale } = await load();
    expect(resolvePixelScale(undefined)).toBe(1);
    expect(resolvePixelScale(Number.NaN)).toBe(1);
    expect(resolvePixelScale(Number.POSITIVE_INFINITY)).toBe(1);
  });

  it("never enlarges above the export (cap at 1) and never collapses a preview", async () => {
    const { resolvePixelScale } = await load();
    // An image that already fits the preview is scale 1 — parity with export.
    expect(resolvePixelScale(1)).toBe(1);
    // A factor above 1 (upscaled) is refused: the preview must not blur LESS
    // than the download than the downscale warrants.
    expect(resolvePixelScale(1.8)).toBe(1);
    // A pathological near-zero shrinks to the floor, not to nothing.
    expect(resolvePixelScale(0.0001)).toBe(0.05);
    expect(resolvePixelScale(0.42)).toBeCloseTo(0.42, 5);
  });
});

describe("applied radii hold export parity at scale 1", () => {
  it("reproduces the untouched full-resolution mapping the Q5-5 test pinned", async () => {
    const h = await load();
    for (const s of STRENGTHS) {
      expect(h.appliedBlurRadiusPx(s, 1)).toBe(h.blurRadiusPx(s));
      expect(h.appliedPixelateBlockPx(s, 1)).toBe(h.pixelateBlockSizePx(s));
    }
    // Feather at scale 1 is the original clamp(…,0,32). It deliberately keeps
    // the shipped `feather || 8` default — an edge value of 0 has always fallen
    // back to 8, and changing that here would move export pixels for a defect no
    // one reported, which this parity fix is not scoped to do.
    expect(h.appliedFeatherPx(10, 1)).toBe(10);
    expect(h.appliedFeatherPx(40, 1)).toBe(32);
    expect(h.appliedFeatherPx(0, 1)).toBe(8);
    expect(h.appliedFeatherPx(undefined, 1)).toBe(8);
  });

  it("treats an omitted scale exactly as the export", async () => {
    const h = await load();
    for (const s of STRENGTHS) {
      expect(h.appliedBlurRadiusPx(s, undefined)).toBe(h.blurRadiusPx(s));
      expect(h.appliedPixelateBlockPx(s, undefined)).toBe(h.pixelateBlockSizePx(s));
    }
  });
});

describe("scaling shrinks every spatial radius together", () => {
  it("multiplies the blur radius by the factor", async () => {
    const h = await load();
    const scale = 0.5;
    for (const s of STRENGTHS) {
      expect(h.appliedBlurRadiusPx(s, scale)).toBeCloseTo(
        h.blurRadiusPx(s) * scale,
        5,
      );
    }
  });

  it("keeps the mosaic block a whole pixel and at least 1", async () => {
    const h = await load();
    for (const s of STRENGTHS) {
      const b = h.appliedPixelateBlockPx(s, 0.42);
      expect(Number.isInteger(b)).toBe(true);
      expect(b).toBeGreaterThanOrEqual(1);
    }
  });

  it("shrinks the feather edge in step with the blur", async () => {
    const h = await load();
    expect(h.appliedFeatherPx(10, 0.5)).toBeCloseTo(5, 5);
  });
});

describe("scaling never re-introduces an inversion", () => {
  it("blur radius stays monotonic non-decreasing in strength at any scale", async () => {
    const h = await load();
    for (const scale of [0.05, 0.42, 0.5, 1]) {
      for (let i = 1; i < STRENGTHS.length; i += 1) {
        expect(h.appliedBlurRadiusPx(STRENGTHS[i]!, scale)).toBeGreaterThanOrEqual(
          h.appliedBlurRadiusPx(STRENGTHS[i - 1]!, scale),
        );
        expect(
          h.appliedPixelateBlockPx(STRENGTHS[i]!, scale),
        ).toBeGreaterThanOrEqual(
          h.appliedPixelateBlockPx(STRENGTHS[i - 1]!, scale),
        );
      }
    }
  });
});
