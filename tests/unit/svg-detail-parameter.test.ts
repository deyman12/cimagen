// B14: the Detail slider used to be decorative — EV-023 measured Detail 1 and
// Detail 10 exporting byte-identical files (2201 == 2201). It is now the
// contour-retention floor of the tracer. These arms pin the mapping the tracer
// consumes; the browser suite pins that the page's slider drives it.
import { describe, expect, it } from "vitest";

import { detailMinPoints } from "../../src/features/svg-converter/lib/svgConverter.js";

describe("detailMinPoints (B14)", () => {
  it("reproduces the historical floor at the slider maximum", () => {
    // Before B14 the tracer kept every contour longer than 2 points; Detail 10
    // must mean exactly that, so the old artifact is the slider's top stop.
    expect(detailMinPoints(10)).toBe(2);
  });

  it("is a geometric ladder — every step doubles the floor", () => {
    expect([9, 8, 7, 6, 5, 4, 3, 2, 1].map(detailMinPoints)).toEqual([
      4, 8, 16, 32, 64, 128, 256, 512, 1024,
    ]);
    // Measured on tests/fixtures/text-image.png at Colors=8: each step changes
    // the emitted geometry (vertices 3087 → 6884 as Detail goes 1 → 10), i.e.
    // the ladder spans the real contour-length distribution, not a dead zone.
  });

  it("monotonically decreases with detail — lower detail never keeps more", () => {
    for (let d = 2; d <= 10; d++) {
      expect(detailMinPoints(d)).toBeLessThan(detailMinPoints(d - 1));
    }
  });

  it("clamps values the UI cannot produce instead of trusting them", () => {
    expect(detailMinPoints(0)).toBe(1024); // below the slider: max filtering
    expect(detailMinPoints(11)).toBe(2); // above the slider: legacy floor
    expect(detailMinPoints(5.6)).toBe(32); // rounds into the ladder
    // An options object from a caller (`convertToSvg` is public surface):
    // every non-finite value falls back to level 10 — the least destructive
    // choice, the function does not try to rank infinities.
    expect(detailMinPoints(NaN)).toBe(2);
    expect(detailMinPoints(Infinity)).toBe(2);
    expect(detailMinPoints(-Infinity)).toBe(2);
  });
});
