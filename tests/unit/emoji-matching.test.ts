// C2 unit layer: the emoji-mosaic matching engine is pure (grid math, block
// sampling over ImageData-like buffers, scoring, border trimming). Font
// measurement and canvas rendering stay in the browser suite.
import { describe, expect, it } from "vitest";

import {
  getNearestEmoji,
  getWorkingGrid,
  sampleBlockAverage,
  trimMosaic,
} from "../../src/features/image-to-emoji-mosaic/lib/emojiMatchEngine.js";
import { toColorMeta } from "../../src/features/image-to-emoji-mosaic/lib/emojiHelpers.js";
import { parseCustomEmojiSet } from "../../src/features/image-to-emoji-mosaic/lib/emojiPalette.js";
import type {
  EmojiCell,
  EmojiMosaicResult,
  EmojiRgb,
  EmojiSample,
} from "../../src/features/image-to-emoji-mosaic/lib/emojiTypes.js";

function makeImageData(rgba: number[], width: number, height: number): ImageData {
  return {
    data: new Uint8ClampedArray(rgba),
    width,
    height,
  } as unknown as ImageData;
}

function makeSample(overrides: Partial<EmojiSample>): EmojiSample {
  return {
    r: 0,
    g: 0,
    b: 0,
    alpha: 1,
    luminance: 0,
    saturation: 0,
    hue: 0,
    ...overrides,
  };
}

describe("getWorkingGrid", () => {
  it("uses defaults when no columns/rows are given", () => {
    expect(getWorkingGrid(100, 100, {})).toEqual({ columns: 48, rows: 32 });
  });

  it("derives rows from aspect ratio when preserving it", () => {
    // 200x100, 48 columns, default compensation 0.58 -> round(0.5*48*0.58)=14
    expect(getWorkingGrid(200, 100, { preserveAspectRatio: true })).toEqual({
      columns: 48,
      rows: 14,
    });
  });

  it("honors an explicit aspect compensation", () => {
    expect(
      getWorkingGrid(100, 100, {
        columns: 10,
        preserveAspectRatio: true,
        aspectCompensation: 1,
      }),
    ).toEqual({ columns: 10, rows: 10 });
  });

  it("clamps both axes to the 4-cell minimum", () => {
    expect(getWorkingGrid(10, 10, { columns: 1, rows: 1 })).toEqual({
      columns: 4,
      rows: 4,
    });
  });
});

describe("sampleBlockAverage", () => {
  it("averages an opaque tile into rgb + derived channels", () => {
    const sample = sampleBlockAverage(
      makeImageData([255, 0, 0, 255], 1, 1),
      1,
      1,
      0,
      0,
      1,
      null,
    );
    expect(sample.r).toBe(255);
    expect(sample.g).toBe(0);
    expect(sample.alpha).toBe(1);
    expect(sample.luminance).toBeCloseTo(255 * 0.299, 6);
    expect(sample.saturation).toBe(1);
    expect(sample.hue).toBe(0);
  });

  it("composites transparent pixels over the background", () => {
    const sample = sampleBlockAverage(
      makeImageData([0, 0, 0, 0], 1, 1),
      1,
      1,
      0,
      0,
      1,
      [255, 255, 255],
    );
    expect(sample.r).toBeCloseTo(255, 6);
    expect(sample.g).toBeCloseTo(255, 6);
    expect(sample.b).toBeCloseTo(255, 6);
    expect(sample.alpha).toBe(0);
    expect(sample.saturation).toBe(0);
  });

  it("averages every pixel of the block", () => {
    // 2x1 row: black opaque + white opaque -> mid gray channel means
    const sample = sampleBlockAverage(
      makeImageData([0, 0, 0, 255, 200, 200, 200, 255], 2, 1),
      2,
      1,
      0,
      0,
      2,
      null,
    );
    expect(sample.r).toBeCloseTo(100, 6);
    expect(sample.alpha).toBeCloseTo(1, 6);
  });
});

describe("getNearestEmoji", () => {
  const dataset = [
    toColorMeta("k", [0, 0, 0], "test"),
    toColorMeta("w", [255, 255, 255], "test"),
    toColorMeta("r", [255, 0, 0], "test"),
  ];

  it("matches a bright sample to the bright emoji in brightness mode", () => {
    const winner = getNearestEmoji(
      makeSample({ r: 250, g: 250, b: 250, luminance: 250 }),
      dataset,
      "brightness",
      {},
    );
    expect(winner.emoji).toBe("w");
  });

  it("matches a red sample to the red emoji in default color mode", () => {
    const winner = getNearestEmoji(
      makeSample({ r: 250, g: 5, b: 5, luminance: 80, saturation: 0.98, hue: 0 }),
      dataset,
      "color",
      {},
    );
    expect(winner.emoji).toBe("r");
  });

  it("is deterministic for the same inputs", () => {
    const sample = makeSample({ r: 120, g: 40, b: 40, luminance: 70, saturation: 0.66 });
    const first = getNearestEmoji(sample, dataset, "hybrid", {});
    const second = getNearestEmoji(sample, dataset, "hybrid", {});
    expect(second.emoji).toBe(first.emoji);
  });
});

describe("trimMosaic", () => {
  const filled = (emoji: string): EmojiCell => ({
    emoji,
    isEmpty: false,
    rgb: [1, 2, 3] as EmojiRgb,
    alpha: 1,
  });
  const empty = (): EmojiCell => ({
    emoji: "",
    isEmpty: true,
    rgb: [0, 0, 0] as EmojiRgb,
    alpha: 0,
  });

  function gridWithCenterFilled(): EmojiMosaicResult {
    const rows = Array.from({ length: 3 }, (_, y) =>
      Array.from({ length: 3 }, (_, x) => (x === 1 && y === 1 ? filled("X") : empty())),
    );
    return { rows, columns: 3, rowCount: 3, text: "" };
  }

  it("crops empty borders and recomputes the text fields", () => {
    const trimmed = trimMosaic(gridWithCenterFilled());
    expect(trimmed.rows).toHaveLength(1);
    expect(trimmed.rows[0]?.[0]?.emoji).toBe("X");
    expect(trimmed.columns).toBe(1);
    expect(trimmed.rowCount).toBe(1);
    expect(trimmed.text).toBe("X");
  });

  it("keeps the payload when nothing is empty", () => {
    const rows = Array.from({ length: 2 }, () => [filled("a"), filled("b")]);
    const trimmed = trimMosaic({ rows, columns: 2, rowCount: 2, text: "" });
    expect(trimmed.text).toBe("ab\nab");
    expect(trimmed.columns).toBe(2);
    expect(trimmed.rowCount).toBe(2);
  });

  it("collapses an all-empty grid to zero size", () => {
    const rows = Array.from({ length: 2 }, () => [empty(), empty()]);
    const trimmed = trimMosaic({ rows, columns: 2, rowCount: 2, text: "" });
    expect(trimmed.rows).toEqual([]);
    expect(trimmed.columns).toBe(0);
    expect(trimmed.rowCount).toBe(0);
    expect(trimmed.text).toBe("");
  });
});

describe("parseCustomEmojiSet", () => {
  it("returns an empty dataset for blank input", () => {
    expect(parseCustomEmojiSet("")).toEqual([]);
    expect(parseCustomEmojiSet("   ")).toEqual([]);
  });

  it("splits space-separated tokens with rotating fallback colors", () => {
    const dataset = parseCustomEmojiSet("a b c");
    expect(dataset).toHaveLength(3);
    expect(dataset[0]?.emoji).toBe("a");
    expect(dataset[0]?.rgb).toEqual([239, 68, 68]);
    expect(dataset[2]?.rgb).toEqual([234, 179, 8]);
    dataset.forEach((entry) => expect(entry.category).toBe("custom"));
  });

  it("splits single-token input by characters", () => {
    expect(parseCustomEmojiSet("ab").map((entry) => entry.emoji)).toEqual(["a", "b"]);
  });
});
