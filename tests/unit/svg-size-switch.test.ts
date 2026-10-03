// EV-138: the settings card's size switch was labelled "Preserve aspect ratio",
// which promised a distinction the product never made. Measured in
// `.scratch/ev138-render.log`: with `viewBox="0 0 840 566"` declared as
// 5000x700 the renderer paints a 1040x700 drawing centred in that box — the
// aspect ratio is preserved in *both* switch states, because the emitted root
// carries no `preserveAspectRatio` attribute and the renderer default is a
// uniform fit. A real stretch needs `preserveAspectRatio="none"`, which nothing
// in the product emits. The label is now "Fit to Width/Height" and these arms
// pin the contract it describes: the switch chooses which box the document
// declares, and never touches the drawing.
import { describe, expect, it, vi } from "vitest";

import { convertToSvg } from "../../src/features/svg-converter/lib/svgConverter.js";

// Small on purpose: the tracer is a pure-JS contour walk and an 840x566 stub
// made this one file cost 8 s of the browser-free layer. Two axes that differ
// from each other and from the typed box are all the contract needs.
const W = 128;
const H = 100;

// `convertToSvg` reaches for exactly three things: `width`, `height`, and
// `getContext("2d").getImageData`. One opaque colour is enough to keep the
// tracer busy, and `posterizeImage` reconstructs an ImageData-shaped object, so
// the node environment needs the same stub `emoji-matching.test.ts:21` hand-rolls
// for its own inputs.
class StubImageData {
  data: Uint8ClampedArray;
  width: number;
  height: number;
  constructor(data: Uint8ClampedArray, width: number, height: number) {
    this.data = data;
    this.width = width;
    this.height = height;
  }
}
vi.stubGlobal("ImageData", StubImageData);

function sourceCanvas(): HTMLCanvasElement {
  const data = new Uint8ClampedArray(W * H * 4);
  for (let i = 0; i < data.length; i += 4) {
    data[i] = 200;
    data[i + 1] = 100;
    data[i + 2] = 50;
    data[i + 3] = 255;
  }
  const imageData = new StubImageData(data, W, H);
  return {
    width: W,
    height: H,
    getContext: () => ({ getImageData: () => imageData }),
  } as unknown as HTMLCanvasElement;
}

const rootOf = (svg: string): string => /<svg[^>]*>/.exec(svg)?.[0] ?? "";

const attr = (svg: string, name: string): string | null =>
  new RegExp(`\\s${name}="([^"]*)"`).exec(rootOf(svg))?.[1] ?? null;

/** Everything the converter drew, with the declared box taken out. */
const geometryOf = (svg: string): string =>
  svg
    .replace(/\swidth="[^"]*"/g, "")
    .replace(/\sheight="[^"]*"/g, "")
    .replace(/\spreserveAspectRatio="[^"]*"/g, "");

describe("convertToSvg fitToWidthHeight (EV-138)", () => {
  const TYPED = { width: 5000, height: 700 };

  it("on: the document declares the typed box, axis by axis", () => {
    const svg = convertToSvg(sourceCanvas(), {
      ...TYPED,
      fitToWidthHeight: true,
    });
    expect([attr(svg, "width"), attr(svg, "height")], "typed box").toEqual([
      "5000",
      "700",
    ]);
    expect(attr(svg, "viewBox"), "the viewBox stays the source").toBe(
      "0 0 128 100",
    );
  });

  it("off: the document declares the source and both fields are ignored", () => {
    const svg = convertToSvg(sourceCanvas(), {
      ...TYPED,
      fitToWidthHeight: false,
    });
    expect(
      [attr(svg, "width"), attr(svg, "height")],
      "neither typed axis leaks into the file",
    ).toEqual(["128", "100"]);
    expect(attr(svg, "viewBox"), "box and viewBox agree, so nothing is fitted").toBe(
      "0 0 128 100",
    );
  });

  it("is on by default — the option name never changed the shipped default", () => {
    const svg = convertToSvg(sourceCanvas(), TYPED);
    expect([attr(svg, "width"), attr(svg, "height")]).toEqual(["5000", "700"]);
  });

  // The assertion that keeps the old label from ever coming back: no state of
  // this switch may distort the drawing, and the only way to distort it is to
  // put a preserveAspectRatio attribute on the root.
  it("never distorts: no state emits a root preserveAspectRatio", () => {
    for (const fitToWidthHeight of [true, false]) {
      const svg = convertToSvg(sourceCanvas(), { ...TYPED, fitToWidthHeight });
      expect(
        rootOf(svg),
        `fitToWidthHeight=${fitToWidthHeight} root attributes`,
      ).not.toMatch(/preserveAspectRatio/i);
    }
  });

  it("moves the declared box only — the traced geometry is identical", () => {
    const on = convertToSvg(sourceCanvas(), { ...TYPED, fitToWidthHeight: true });
    const off = convertToSvg(sourceCanvas(), {
      ...TYPED,
      fitToWidthHeight: false,
    });
    expect(
      geometryOf(off),
      "the same bytes apart from width/height",
    ).toBe(geometryOf(on));
    expect(on, "and the switch really does differ somewhere").not.toBe(off);
  });
});
