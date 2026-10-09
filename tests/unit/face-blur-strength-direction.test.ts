import { join } from "node:path";

import { describe, expect, it } from "vitest";

/**
 * Roadmap 05, Q5-5 — the direction of the "Blur Strength" control.
 *
 * Dogfooding observed "smaller value → stronger blur" and the honest response
 * is to check the mapping rather than rename a label to match a misreading. Both
 * strength→effect functions below are monotonic NON-DECREASING in `strength`:
 * a larger strength is a larger blur radius (smoother output) and, for pixelate,
 * a larger mosaic block (coarser output). Neither inverts, so the finding is a
 * rendered-perception question, not a code defect — and these pure helpers are
 * the regression lock that keeps a future refactor from quietly flipping it.
 *
 * The rendered-pixel half of the proof lives at the real surface in
 * `tests/tools/face-blur.spec.ts`, because a Canvas blur cannot run in the node
 * unit environment.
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
  blurRadiusPx: (strength: number | undefined) => number;
  pixelateBlockSizePx: (strength: number | undefined) => number;
};

const load = async (): Promise<Helpers> => {
  const mod = await import(MODULE);
  return {
    blurRadiusPx: mod.blurRadiusPx,
    pixelateBlockSizePx: mod.pixelateBlockSizePx,
  };
};

const STRENGTH_GRID = [4, 8, 12, 18, 24, 30, 36];

describe("face-blur strength direction", () => {
  it("maps a larger strength to a larger blur radius (never smaller)", async () => {
    const { blurRadiusPx } = await load();
    // The slider's declared range is 4–36 and the clamp floor/ceiling is 2/36,
    // so across the whole control the radius is exactly the strength: strictly
    // rising.
    expect(blurRadiusPx(4)).toBe(4);
    expect(blurRadiusPx(18)).toBe(18);
    expect(blurRadiusPx(36)).toBe(36);

    let previous = -Infinity;
    for (const strength of STRENGTH_GRID) {
      const radius = blurRadiusPx(strength);
      expect(radius, `radius at ${strength}`).toBeGreaterThanOrEqual(previous);
      previous = radius;
    }
  });

  it("maps a larger strength to a coarser pixelate block (never finer)", async () => {
    const { pixelateBlockSizePx } = await load();
    // Block size is the mosaic's intensity: bigger block = more destroyed. It
    // rises with strength and plateaus at the 32 clamp, so 36 is the same as 32.
    expect(pixelateBlockSizePx(4)).toBe(4);
    expect(pixelateBlockSizePx(36)).toBe(32);
    expect(pixelateBlockSizePx(4)).toBeLessThan(pixelateBlockSizePx(36));

    let previous = -Infinity;
    for (const strength of STRENGTH_GRID) {
      const block = pixelateBlockSizePx(strength);
      expect(block, `block at ${strength}`).toBeGreaterThanOrEqual(previous);
      previous = block;
    }
  });

  it("is not inverted: neither effect's intensity decreases as strength rises", async () => {
    const { blurRadiusPx, pixelateBlockSizePx } = await load();
    // A single sweep from the smallest to the largest control value: both
    // intensities must end at or above where they started. If either dropped,
    // the label and the behaviour would disagree — exactly the bug the finding
    // feared, and the thing this test makes impossible to introduce silently.
    const lo = 4;
    const hi = 36;
    expect(blurRadiusPx(hi)).toBeGreaterThanOrEqual(blurRadiusPx(lo));
    expect(pixelateBlockSizePx(hi)).toBeGreaterThanOrEqual(
      pixelateBlockSizePx(lo),
    );
  });

  it("honours the documented fallbacks when strength is absent", async () => {
    const { blurRadiusPx, pixelateBlockSizePx } = await load();
    // The pipeline reads `settings.strength || N`; the helpers carry those
    // defaults, so an omitted strength is a mid-range blur, not zero or a jump.
    expect(blurRadiusPx(undefined)).toBe(14);
    expect(pixelateBlockSizePx(undefined)).toBe(12);
  });
});
