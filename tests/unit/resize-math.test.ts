import { describe, expect, it } from "vitest";
import {
  CUSTOM_PRESET_ID,
  MAX_DIMENSION,
  MAX_PERCENT,
  MIN_DIMENSION,
  MIN_PERCENT,
  RESIZE_PRESETS,
  describeChange,
  findPreset,
  formatSize,
  heightForWidth,
  resolveTargetSize,
  widthForHeight,
  type ResizeSettings,
} from "../../src/features/image-resizer/lib/resizeMath.js";

/**
 * EX-02: the arithmetic behind every number the resizer puts in a file name.
 *
 * The claim this file protects is that the resolver is *total and honest*: it
 * never clamps a request the browser cannot serve, it never re-derives a size the
 * panel did not ask for, and it says out loud when the output abandons the
 * source's shape. Each arm is written so the mutation it refuses would be
 * visible — an invented clamp, a lock that only follows whichever row the panel
 * happens to be previewing, a distortion reported as a clean resize.
 */

const SOURCE = { width: 1000, height: 500 };

function settings(partial: Partial<ResizeSettings> = {}): ResizeSettings {
  return {
    mode: "pixels",
    width: 800,
    height: 400,
    percent: 100,
    lockAspect: false,
    presetId: CUSTOM_PRESET_ID,
    ...partial,
  };
}

describe("percent mode", () => {
  it("at 100 % returns the source exactly", () => {
    expect(
      resolveTargetSize(SOURCE, settings({ mode: "percent", percent: 100 })),
    ).toEqual({
      width: 1000,
      height: 500,
      refusal: null,
      distorted: false,
    });
  });

  it("scales both sides and survives the rounding without calling it a stretch", () => {
    const odd = { width: 1001, height: 999 };
    const result = resolveTargetSize(
      odd,
      settings({ mode: "percent", percent: 50 }),
    );
    expect(result).toEqual({
      width: 501,
      height: 500,
      refusal: null,
      distorted: false,
    });
  });

  it("reads `percent`, not the pixel fields — the panel can hold stale numbers", () => {
    const result = resolveTargetSize(
      SOURCE,
      settings({ mode: "percent", percent: 25, width: 800, height: 400 }),
    );
    expect([result.width, result.height]).toEqual([250, 125]);
  });

  it("refuses rather than clamps when a percentage crosses the measured bound", () => {
    const big = { width: MAX_DIMENSION, height: 10 };
    const result = resolveTargetSize(
      big,
      settings({ mode: "percent", percent: MAX_PERCENT }),
    );
    expect(result.width).toBe(MAX_DIMENSION * 4);
    expect(result.refusal).toBe(
      `${MAX_DIMENSION * 4} x 40 exceeds the ${MAX_DIMENSION} px limit`,
    );
  });

  it("keeps the bounds it advertises as data the controls read", () => {
    expect([MIN_PERCENT, MAX_PERCENT]).toEqual([1, 400]);
    expect([MIN_DIMENSION, MAX_DIMENSION]).toEqual([1, 16384]);
  });
});

describe("pixels mode", () => {
  it("with the lock off uses both fields as written, even against the source ratio", () => {
    const result = resolveTargetSize(
      SOURCE,
      settings({ width: 500, height: 500, lockAspect: false }),
    );
    expect([result.width, result.height]).toEqual([500, 500]);
    expect(result.distorted).toBe(true);
  });

  it("with the lock on derives height from this source, ignoring the stale field", () => {
    const result = resolveTargetSize(
      SOURCE,
      settings({ width: 500, height: 500, lockAspect: true }),
    );
    expect(result).toEqual({
      width: 500,
      height: 250,
      refusal: null,
      distorted: false,
    });
  });

  it("derives per source, which is why the lock is in the resolver, not the panel", () => {
    // The batch case, stated as one arm: a single width applied to two files of
    // different shapes must give two different heights. A writer-side lock would
    // have paired 500 x 250 once and stretched the 1:1 file to it.
    const settings_ = settings({ width: 500, height: 500, lockAspect: true });
    expect(
      [SOURCE, { width: 800, height: 800 }].map((source) => {
        const target = resolveTargetSize(source, settings_);
        return [target.width, target.height, target.distorted];
      }),
    ).toEqual([
      [500, 250, false],
      [500, 500, false],
    ]);
  });

  it("does not report a one-pixel rounding drift as a distortion", () => {
    const result = resolveTargetSize(
      { width: 1500, height: 1000 },
      settings({ width: 300, height: 200 }),
    );
    expect(result.distorted).toBe(false);
  });

  it("measures a 1:1 target against a 16:9 source as a stretch", () => {
    const result = resolveTargetSize(
      { width: 1920, height: 1080 },
      settings({ width: 800, height: 800 }),
    );
    expect(result.distorted).toBe(true);
  });

  it("refuses an over-limit target and leaves the numbers intact for the row to show", () => {
    const result = resolveTargetSize(
      SOURCE,
      settings({ width: MAX_DIMENSION + 1, height: 10 }),
    );
    expect(result.width).toBe(MAX_DIMENSION + 1);
    expect(result.refusal).toBe(
      `${MAX_DIMENSION + 1} x 10 exceeds the ${MAX_DIMENSION} px limit`,
    );
  });

  it("refuses a derived height that crosses the bound too", () => {
    // Locking is not a safety guarantee: a very wide source at a legal width can
    // still ask for a side the measured browser cannot paint.
    const result = resolveTargetSize(
      { width: 10, height: 5 },
      settings({ width: MAX_DIMENSION, height: 10, lockAspect: true }),
    );
    expect([result.width, result.height]).toEqual([
      MAX_DIMENSION,
      MAX_DIMENSION / 2,
    ]);
    expect(result.refusal).toBeNull();

    const over = resolveTargetSize(
      { width: 100, height: 3000 },
      settings({ width: MAX_DIMENSION, height: 10, lockAspect: true }),
    );
    expect(over.refusal).toBe(
      `${MAX_DIMENSION} x ${30 * MAX_DIMENSION} exceeds the ${MAX_DIMENSION} px limit`,
    );
  });

  it("accepts the largest side the measured browser survived", () => {
    const result = resolveTargetSize(
      SOURCE,
      settings({ width: MAX_DIMENSION, height: MAX_DIMENSION }),
    );
    expect(result.refusal).toBeNull();
  });

  it("turns an untypeable value into the smallest real canvas instead of zero", () => {
    // `NumberField` clamps on blur, so a 0 or a NaN only reaches here from a
    // stale draft. A 0-wide canvas cannot be encoded, so the floor is 1 px.
    const result = resolveTargetSize(SOURCE, settings({ width: 0, height: 0 }));
    expect([result.width, result.height]).toEqual([MIN_DIMENSION, MIN_DIMENSION]);
    expect(result.refusal).toBeNull();
    expect(
      resolveTargetSize(SOURCE, settings({ width: Number.NaN, height: 20 })).width,
    ).toBe(MIN_DIMENSION);
  });
});

describe("the derived-side helpers", () => {
  it("derives height from width against the source shape", () => {
    expect(heightForWidth(SOURCE, 500)).toBe(250);
    expect(heightForWidth({ width: 3, height: 2 }, 100)).toBe(67);
  });

  it("derives width from height against the source shape", () => {
    expect(widthForHeight(SOURCE, 250)).toBe(500);
    expect(widthForHeight({ width: 2, height: 3 }, 100)).toBe(67);
  });

  it("never derives a side below one pixel", () => {
    expect(heightForWidth({ width: 10000, height: 1 }, 1)).toBe(MIN_DIMENSION);
    expect(widthForHeight({ width: 1, height: 10000 }, 1)).toBe(MIN_DIMENSION);
  });

  it("are the same arithmetic the locked resolver runs", () => {
    // The panel previews a per-row target through `resolveTargetSize`; if it ever
    // hand-computed with these helpers instead, the preview and the file name
    // could disagree. So the pair is asserted equal, not merely both present.
    const width = 640;
    expect(
      resolveTargetSize(SOURCE, settings({ width, height: 999, lockAspect: true })),
    ).toEqual({
      width,
      height: heightForWidth(SOURCE, width),
      refusal: null,
      distorted: false,
    });
  });

  it("gives the height field back to the user when the lock opens", () => {
    // `widthForHeight` is why an unlock can keep the *other* side: a panel that
    // only ever derived one way loses the number the user was reading.
    expect(widthForHeight(SOURCE, 250)).toBe(500);
    expect(
      resolveTargetSize(SOURCE, settings({ width: 700, height: 350, lockAspect: false })),
    ).toMatchObject({ width: 700, height: 350 });
  });
});

describe("describeChange", () => {
  it("compares pixel count, not one side", () => {
    // 2000 x 200 from 1000 x 500 is twice as wide and still has fewer pixels.
    // A rule that read `width` alone would call that an enlargement, and one that
    // read `height` alone would say the same about 400 x 1000.
    expect(
      describeChange({ width: 1000, height: 500 }, { width: 2000, height: 200 }),
    ).toBe("reduce");
    expect(
      describeChange({ width: 1000, height: 500 }, { width: 400, height: 1000 }),
    ).toBe("reduce");
  });

  it("names an enlargement, and the untouched case as neither", () => {
    expect(
      describeChange(SOURCE, { width: 2000, height: 1000 }),
    ).toBe("enlarge");
    expect(describeChange(SOURCE, SOURCE)).toBe("same");
  });
});

describe("the preset table", () => {
  it("is the five named sizes, written out", () => {
    expect(RESIZE_PRESETS.map((preset) => [preset.id, preset.width, preset.height])).toEqual([
      ["square-social", 1080, 1080],
      ["square-icon", 512, 512],
      ["hd", 1280, 720],
      ["full-hd", 1920, 1080],
      ["portrait", 1080, 1920],
    ]);
  });

  it("labels each preset with the size it writes, so the copy cannot drift", () => {
    for (const preset of RESIZE_PRESETS) {
      expect(preset.label).toContain(String(preset.width));
      expect(preset.label).toContain(String(preset.height));
    }
  });

  it("resolves an id, and refuses to invent a preset for an unknown one", () => {
    expect(findPreset("hd")?.label).toBe("HD 1280 x 720");
    expect(findPreset(CUSTOM_PRESET_ID)).toBeNull();
    expect(findPreset("not-a-preset")).toBeNull();
  });

  it("spells a size the way every row, badge and file name spells it", () => {
    expect(formatSize({ width: 1080, height: 1920 })).toBe("1080 x 1920");
  });

  it("keeps every preset inside the measured bound", () => {
    for (const preset of RESIZE_PRESETS) {
      expect(preset.width).toBeLessThanOrEqual(MAX_DIMENSION);
      expect(preset.height).toBeLessThanOrEqual(MAX_DIMENSION);
    }
  });
});
