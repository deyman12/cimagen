// B15: the SVG converter's Width/Height fields write their value straight into the
// document, so an emptied field (`Number("") === 0`) exported `width="0"` and a
// pasted `-5` exported `width="-5"` — well-formed files that render nothing.
// Every value below is one the field really produced, read off the live page in
// Phase 33 (.scratch/p33-probe.log, .scratch/p33-probe-fill2.log).
import { describe, expect, it } from "vitest";

import { usableSvgSize } from "../../src/features/svg-converter/lib/svgConverter.js";

// The source canvas of tests/fixtures/small-image.png.
const CANVAS = 128;

describe("usableSvgSize", () => {
  it("keeps a size a renderer can draw", () => {
    expect(usableSvgSize(800, CANVAS)).toBe(800);
    expect(usableSvgSize(1, CANVAS)).toBe(1);
    // Measured: 300.7 declares `width="300.7"` and rasterises at 301x600. A
    // fraction that reaches a pixel is not a defect, so the guard does not round.
    expect(usableSvgSize(300.7, CANVAS)).toBe(300.7);
  });

  it("refuses the emptied field", () => {
    // The card writes Number(e.target.value), and clearing the box reports "".
    expect(usableSvgSize(Number(""), CANVAS)).toBe(CANVAS);
    expect(usableSvgSize(0, CANVAS)).toBe(CANVAS);
  });

  it("refuses the values a number field sanitises to empty", () => {
    // Measured at the surface: fill("1e400") leaves the field reporting "0",
    // because the browser will not hold a non-finite value.
    expect(usableSvgSize(Number("1e400"), CANVAS)).toBe(CANVAS);
    expect(usableSvgSize(Infinity, CANVAS)).toBe(CANVAS);
    expect(usableSvgSize(Number("abc"), CANVAS)).toBe(CANVAS);
  });

  it("refuses a pasted negative or a sub-pixel length", () => {
    // Typing "-5" cannot reach the app — input[type=number] eats the sign and the
    // field reports "05". Pasting it can.
    expect(usableSvgSize(-5, CANVAS)).toBe(CANVAS);
    expect(usableSvgSize(-0.5, CANVAS)).toBe(CANVAS);
    // Measured: 5e-10 is positive and finite, and the preview rasterised at 0x600.
    expect(usableSvgSize(5e-10, CANVAS)).toBe(CANVAS);
  });

  it("leaves an upper bound to the renderer", () => {
    // Measured: the app declared `width="1e+21"` and Chromium clamped its own
    // raster to 33554428px. Inventing an app-side maximum is outside this item.
    expect(usableSvgSize(1e21, CANVAS)).toBe(1e21);
  });

  it("falls back to the axis it guards", () => {
    // Width and height are guarded independently, so a cleared Width restores
    // 128 while a typed Height keeps 600 — matching what `preserveAspectRatio:
    // false` already emits per axis.
    expect(usableSvgSize(0, 128)).toBe(128);
    expect(usableSvgSize(600, 128)).toBe(600);
  });
});
