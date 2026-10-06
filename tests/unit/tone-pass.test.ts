import { describe, expect, it } from "vitest";
import {
  buildToneChain,
  isNeutralChain,
  tonePixel,
  type ToneSettings,
  type ToneStep,
} from "../../src/features/image-adjust/lib/tonePass.js";

/**
 * EX-03: the tone pass, as the pure maths it is.
 *
 * `applyToneChain` only exists in a browser, so this file cannot prove that a
 * toned picture looks right or that alpha survives the round trip through
 * `getImageData` — `tests/tools/image-adjust.spec.ts` drives the real page,
 * uploads a file and reads the pixels back. What is provable here is the part
 * with no browser to hide it in: which control is a no-op, in what order the
 * rest run, what "clamp after each one" costs a pixel, and that the coefficients
 * still spell the CSS filter definitions they claim to implement.
 *
 * The last arm is the reason this file exists. The first draft of `hueStep` mixed
 * the sine terms of the SVG `hueRotate` rows, and every check that could be run
 * against a black-on-white fixture passed — a hue error is invisible on grey. It
 * took a coloured sample to show grey moving to `128,220,137`. A reference
 * written from the definitions, in the shape the definitions are written in, is
 * the version that cannot agree with a transposed row.
 */

const NEUTRAL: ToneSettings = {
  temperature: 0,
  brightness: 100,
  contrast: 100,
  saturation: 100,
  hue: 0,
};

const settings = (patch: Partial<ToneSettings>): ToneSettings => ({
  ...NEUTRAL,
  ...patch,
});

const run = (chain: readonly ToneStep[], r: number, g: number, b: number) => {
  const out: [number, number, number] = [0, 0, 0];
  tonePixel(chain, r, g, b, out);
  return out;
};

/** The clamp the pass applies between every control. */
const clamp8 = (value: number): number =>
  value <= 0 ? 0 : value >= 255 ? 255 : Math.round(value);

/**
 * The five controls restated one at a time, from the definitions the source
 * documents: a diagonal gain, `brightness()`, `contrast()`, `saturate()` and the
 * SVG `hueRotate` matrix, each clamped before the next one sees it. Deliberately
 * not shaped like the implementation — per-channel maths, not a flat affine.
 */
function referenceTone(s: ToneSettings, rgb: [number, number, number]): [number, number, number] {
  const [r0, g0, b0] = rgb;
  const LR = 0.2126;
  const LG = 0.7152;
  const LB = 0.0722;

  // 1. white balance: red up as the image warms, blue down by the same amount.
  const warmth = (s.temperature / 100) * 0.25;
  let r = clamp8(r0 * (1 + warmth));
  let g = clamp8(g0);
  let b = clamp8(b0 * (1 - warmth));

  // 2. brightness(): scale.
  const bright = s.brightness / 100;
  r = clamp8(r * bright);
  g = clamp8(g * bright);
  b = clamp8(b * bright);

  // 3. contrast(): scale about mid grey, so the offset moves with the slope.
  const co = s.contrast / 100;
  const shift = 127.5 * (1 - co);
  r = clamp8(r * co + shift);
  g = clamp8(g * co + shift);
  b = clamp8(b * co + shift);

  // 4. saturate(): pull each channel away from the luma it shares with the others.
  const sat = s.saturation / 100;
  const luma = LR * r + LG * g + LB * b;
  r = clamp8(luma + sat * (r - luma));
  g = clamp8(luma + sat * (g - luma));
  b = clamp8(luma + sat * (b - luma));

  // 5. hue-rotate(): the SVG feColorMatrix type="hueRotate" coefficient table.
  const rad = (s.hue * Math.PI) / 180;
  const c = Math.cos(rad);
  const sin = Math.sin(rad);
  // Row-for-row the SVG feColorMatrix type="hueRotate" table, with the decimal
  // constants the spec writes instead of the (1 - luma) shorthand, so a
  // transposed sine term has nowhere to hide.
  const m = [
    [LR + (1 - LR) * c - LR * sin, LG - LG * c - LG * sin, LB - LB * c + (1 - LB) * sin],
    [LR - LR * c + 0.143 * sin, LG + (1 - LG) * c + 0.14 * sin, LB - LB * c - 0.283 * sin],
    [LR - LR * c - (1 - LR) * sin, LG - LG * c + LG * sin, LB + (1 - LB) * c + LB * sin],
  ];
  const nextR = m[0]![0]! * r + m[0]![1]! * g + m[0]![2]! * b;
  const nextG = m[1]![0]! * r + m[1]![1]! * g + m[1]![2]! * b;
  const nextB = m[2]![0]! * r + m[2]![1]! * g + m[2]![2]! * b;
  return [clamp8(nextR), clamp8(nextG), clamp8(nextB)];
}

describe("the tone chain — which controls are no-ops", () => {
  it("drops all five at their neutral values, and an empty chain moves nothing", () => {
    const chain = buildToneChain(NEUTRAL);
    expect(chain, "every neutral control is exactly the identity").toEqual([]);
    expect(isNeutralChain(chain)).toBe(true);
    for (const rgb of [[0, 0, 0], [255, 255, 255], [17, 89, 240], [128, 127, 129]] as const) {
      expect(run(chain, rgb[0], rgb[1], rgb[2]), `${rgb} through an empty chain`).toEqual([
        rgb[0],
        rgb[1],
        rgb[2],
      ]);
    }
  });

  it("keeps exactly the one step a single moved control needs", () => {
    const cases: Array<[string, Partial<ToneSettings>]> = [
      ["temperature", { temperature: 1 }],
      ["brightness", { brightness: 101 }],
      ["contrast", { contrast: 99 }],
      ["saturation", { saturation: 0 }],
      ["hue", { hue: 1 }],
    ];
    for (const [name, patch] of cases) {
      const chain = buildToneChain(settings(patch));
      expect(chain, `${name} at a notch off neutral`).toHaveLength(1);
      expect(isNeutralChain(chain), `${name} is not neutral`).toBe(false);
      expect(chain[0]).toHaveLength(12);
    }
  });

  it("keeps every step when all five are moved, in pipeline order", () => {
    const tuned = settings({
      temperature: 20,
      brightness: 120,
      contrast: 130,
      saturation: 150,
      hue: 75,
    });
    const chain = buildToneChain(tuned);
    expect(chain).toHaveLength(5);

    // Each control is its own affine, so the composed chain is exactly the five
    // single-control chains concatenated — which only holds in the order the
    // pipeline declares: balance, then the two luminance controls, then chroma.
    const order: Partial<ToneSettings>[] = [
      { temperature: 20 },
      { brightness: 120 },
      { contrast: 130 },
      { saturation: 150 },
      { hue: 75 },
    ];
    expect(chain).toEqual(
      order.flatMap((patch) => Array.from(buildToneChain(settings(patch)))),
    );

    // White balance leads it, and is the only step that treats red and blue
    // differently: a warm image is a red gain against a blue one.
    const [balance] = chain;
    expect(balance![0]).toBeGreaterThan(1);
    expect(balance![10]).toBeLessThan(1);
    expect(balance![1]).toBe(0);

    // Contrast is the only step with an offset, because it pivots about mid grey.
    const offsets = chain.map((step) => [step[3], step[7], step[11]]);
    expect(offsets.map(([, , blue], index) => (blue === 0 ? index : -1))).toEqual([
      0,
      1,
      -1,
      3,
      4,
    ]);
  });
});

describe("the tone pass — per-pixel behaviour", () => {
  const SAMPLES: Array<[number, number, number]> = [
    [0, 0, 0],
    [255, 255, 255],
    [128, 128, 128],
    [255, 0, 0],
    [0, 255, 0],
    [0, 0, 255],
    [17, 89, 240],
    [240, 10, 210],
    [90, 90, 91],
    [1, 2, 3],
  ];

  it("agrees with the filter definitions, control by control", () => {
    const cases: Partial<ToneSettings>[] = [
      { temperature: 100 },
      { temperature: -100 },
      { brightness: 190 },
      { brightness: 30 },
      { contrast: 175 },
      { contrast: 40 },
      { saturation: 0 },
      { saturation: 200 },
      { hue: 45 },
      { hue: 90 },
      { hue: 137 },
      { hue: 180 },
      { hue: -180 },
      { hue: -60 },
      { temperature: 35, brightness: 120, contrast: 90, saturation: 150, hue: -40 },
      { temperature: -80, brightness: 60, contrast: 160, saturation: 20, hue: 20 },
    ];
    for (const patch of cases) {
      const tuned = settings(patch);
      const chain = buildToneChain(tuned);
      for (const rgb of SAMPLES) {
        expect(
          run(chain, rgb[0], rgb[1], rgb[2]),
          `${JSON.stringify(patch)} on ${rgb}`,
        ).toEqual(referenceTone(tuned, rgb));
      }
    }
  });

  it("clamps after every control, which is what the renderer does", () => {
    // brightness 200 then saturate(0): clamping between the two averages the
    // channels to 204,204,204; deferring the clamp carries the 400 into the
    // average and lands on 235. Measured against `ctx.filter`, the browser is the
    // first one, and the difference is 31 levels.
    const chain = buildToneChain(settings({ brightness: 200, saturation: 0 }));
    expect(run(chain, 200, 100, 50)).toEqual([204, 204, 204]);
    const deferred = clamp8(
      0.2126 * 400 + 0.7152 * 200 + 0.0722 * 100,
    );
    expect(deferred).toBe(235);
  });

  it("applies the pipeline order, not an arbitrary one", () => {
    // White balance first, then contrast: contrast(0) flattens everything to mid
    // grey, so a cast applied *after* it would still show up and one applied
    // before it would not.
    const warmThenFlat = buildToneChain(settings({ temperature: 100, contrast: 0 }));
    expect(run(warmThenFlat, 200, 120, 60)).toEqual([128, 128, 128]);
    const flatThenWarm = [
      ...buildToneChain(settings({ contrast: 0 })),
      ...buildToneChain(settings({ temperature: 100 })),
    ];
    expect(run(flatThenWarm, 200, 120, 60)).not.toEqual([128, 128, 128]);
  });

  it("rounds toward the nearest byte, and keeps a neutral ramp neutral", () => {
    // temperature 10 takes blue 100 to 97.5: up to 98, not down to 97.
    const chain = buildToneChain(settings({ temperature: 10 }));
    expect(run(chain, 100, 100, 100)[2]).toBe(98);

    const hueOnly = buildToneChain(settings({ hue: 137 }));
    for (const grey of [0, 32, 64, 127, 128, 192, 224, 250, 255]) {
      const [r, g, b] = run(hueOnly, grey, grey, grey);
      expect([r, g, b], `grey ${grey} through hue 137`).toEqual([grey, grey, grey]);
    }
    // And the two extremes of the range, which is where a transposed sine row
    // shows up as a tint.
    for (const hue of [-180, -90, -1, 1, 90, 180]) {
      const chain2 = buildToneChain(settings({ hue }));
      expect(run(chain2, 128, 128, 128), `grey through hue ${hue}`).toEqual([128, 128, 128]);
    }
  });

  it("makes saturation 0 the luma, and leaves alpha out of the maths", () => {
    const chain = buildToneChain(settings({ saturation: 0 }));
    const [r, g, b] = run(chain, 17, 89, 240);
    // 0.2126·17 + 0.7152·89 + 0.0722·240 = 84.595, and the pass rounds.
    expect([r, g, b]).toEqual([85, 85, 85]);
    expect(clamp8(0.2126 * 17 + 0.7152 * 89 + 0.0722 * 240)).toBe(85);
    // `tonePixel` has three outputs for three channels: there is no fourth value
    // it can overwrite, which is what keeps a transparent PNG transparent. The
    // round trip through `getImageData` itself is proved in the browser arm.
  });
});
