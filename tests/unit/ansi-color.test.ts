// C2 unit layer: the ANSI color core (quantization + escape sequences) is pure;
// tile sampling and terminal rendering stay in the browser suite.
import { describe, expect, it } from "vitest";

import {
  colorsEqual,
  escapeSequence,
  mapColor,
} from "../../src/features/image-to-ansi-art/lib/ansiPalette.js";
import {
  parseHexColor,
  rgbToHex,
} from "../../src/features/image-to-ansi-art/lib/ansiHelpers.js";

describe("mapColor", () => {
  it("quantizes saturated colors to the 6x6x6 cube", () => {
    expect(mapColor([255, 0, 0], "ansi256")).toEqual({
      type: "ansi256",
      value: 196,
      css: "#ff0000",
    });
  });

  it("uses the 24-step gray ramp for neutral colors", () => {
    const gray = mapColor([128, 128, 128], "ansi256");
    expect(gray.type).toBe("ansi256");
    expect(gray.value).toBe(244);
    expect(mapColor([0, 0, 0], "ansi256").value).toBe(16);
    expect(mapColor([255, 255, 255], "ansi256").value).toBe(231);
  });

  it("reduces to luma in grayscale mode", () => {
    expect(mapColor([255, 0, 0], "grayscale")).toEqual({
      type: "truecolor",
      value: [76, 76, 76],
      css: "#4c4c4c",
    });
  });

  it("binarizes at the 128 luma threshold in monochrome mode", () => {
    expect(mapColor([10, 10, 10], "monochrome").value).toEqual([0, 0, 0]);
    expect(mapColor([200, 200, 200], "monochrome").value).toEqual([255, 255, 255]);
  });

  it("passes colors through in truecolor mode", () => {
    expect(mapColor([1, 2, 3], "truecolor")).toEqual({
      type: "truecolor",
      value: [1, 2, 3],
      css: "#010203",
    });
  });
});

describe("escapeSequence", () => {
  const esc = String.fromCharCode(27);

  it("renders nothing for a null color", () => {
    expect(escapeSequence(null, false)).toBe("");
  });

  it("formats ansi256 foreground and background codes", () => {
    const color = mapColor([255, 0, 0], "ansi256");
    expect(escapeSequence(color, false)).toBe(`${esc}[38;5;196m`);
    expect(escapeSequence(color, true)).toBe(`${esc}[48;5;196m`);
  });

  it("formats truecolor foreground and background codes", () => {
    const color = mapColor([10, 20, 30], "truecolor");
    expect(escapeSequence(color, false)).toBe(`${esc}[38;2;10;20;30m`);
    expect(escapeSequence(color, true)).toBe(`${esc}[48;2;10;20;30m`);
  });
});

describe("colorsEqual", () => {
  it("treats two nulls as equal and null vs a color as unequal", () => {
    expect(colorsEqual(null, null)).toBe(true);
    expect(colorsEqual(null, mapColor([0, 0, 0], "truecolor"))).toBe(false);
  });

  it("compares ansi256 indexes", () => {
    const red = mapColor([255, 0, 0], "ansi256");
    const nearRed = mapColor([250, 0, 0], "ansi256");
    const blue = mapColor([0, 0, 255], "ansi256");
    expect(colorsEqual(red, nearRed)).toBe(true);
    expect(colorsEqual(red, blue)).toBe(false);
  });

  it("compares truecolor channel triples", () => {
    expect(
      colorsEqual(mapColor([1, 2, 3], "truecolor"), mapColor([1, 2, 3], "truecolor")),
    ).toBe(true);
    expect(
      colorsEqual(mapColor([1, 2, 3], "truecolor"), mapColor([1, 2, 4], "truecolor")),
    ).toBe(false);
  });

  it("never equates different color types", () => {
    expect(
      colorsEqual(mapColor([0, 0, 0], "ansi256"), mapColor([0, 0, 0], "truecolor")),
    ).toBe(false);
  });
});

describe("hex helpers", () => {
  it("expands 3-digit hex and trims the hash", () => {
    expect(parseHexColor("#f00")).toEqual([255, 0, 0]);
    expect(parseHexColor(" 3366cc ")).toEqual([0x33, 0x66, 0xcc]);
  });

  it("clamps, rounds and pads on the way out", () => {
    expect(rgbToHex(300, -10, 12.4)).toBe("#ff000c");
  });

  it("round-trips a canonical hex value", () => {
    expect(rgbToHex(...parseHexColor("#3366cc"))).toBe("#3366cc");
  });
});