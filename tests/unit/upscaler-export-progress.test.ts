// A8-C5: the export-progress surface may only show what the pipeline measured.
// `upscaleProgressState` is the single fold point for one `onStatus` emission, so
// the two rules that make the surface truthful are pinned here — the third is
// pinned in the browser, where the stream is real.
//
// Every input below is a message the pipeline actually emits; the sequences come
// from the Phase-48 probe of the live page (.scratch/p48-a8c5-probe-fast.json):
// model load → warmup → patch line → 38 inference ticks (2%..100%) → postprocess.
import { describe, expect, it } from "vitest";

import { upscaleProgressState } from "../../src/features/image-upscaler/lib/imageUpscalerHelpers.js";

describe("upscaleProgressState", () => {
  it("keeps a measured inference percentage", () => {
    expect(upscaleProgressState("Upscaling 47%", 0.47)).toEqual({
      stage: "Upscaling",
      message: "Upscaling 47%",
      percent: 47,
    });
    // The model forwards the number it displayed, so text and bar cannot drift.
    expect(upscaleProgressState("Upscaling 1%", 1 / 100).percent).toBe(1);
    expect(upscaleProgressState("Upscaling 100%", 1).percent).toBe(100);
  });

  it("announces a stage once, not once per percentage tick", () => {
    // ~38 ticks fire for one inference pass; the live region must see one
    // "Upscaling" for all of them.
    const stages = [0.02, 0.24, 0.47, 0.88, 1].map(
      (p) => upscaleProgressState(`Upscaling ${Math.round(p * 100)}%`, p).stage,
    );
    expect(new Set(stages).size).toBe(1);
    expect(stages[0]).toBe("Upscaling");

    // Stages without a trailing percentage are their own name, verbatim.
    expect(upscaleProgressState("Warming 104px patches", undefined).stage).toBe(
      "Warming 104px patches",
    );
    expect(upscaleProgressState("Post-processing output", undefined).stage).toBe(
      "Post-processing output",
    );
  });

  it("drops the percentage when the stage does not measure one", () => {
    // THE honesty rule. Measured: post-processing ran 89 s after inference
    // reported 100%, so inheriting the last value would park a determinate bar
    // on the longest unmeasured stretch of the export.
    const inference = upscaleProgressState("Upscaling 100%", 1);
    expect(inference.percent).toBe(100);
    expect(upscaleProgressState("Post-processing output", undefined).percent).toBeNull();

    // Same before inference ever starts (load + warmup are unmeasured too).
    expect(upscaleProgressState("Loading model", undefined).percent).toBeNull();
    expect(
      upscaleProgressState("Downloading ESRGAN Slim assets if needed", undefined)
        .percent,
    ).toBeNull();
  });

  it("clamps a reported fraction instead of trusting it", () => {
    // A bar wider than its track is a rendering bug; a negative one is worse.
    expect(upscaleProgressState("Upscaling 103%", 1.03).percent).toBe(100);
    expect(upscaleProgressState("Upscaling 103%", -0.4).percent).toBe(0);
    // Non-finite values are not measurements — they mean "no number".
    expect(upscaleProgressState("Upscaling NaN", Number.NaN).percent).toBeNull();
    expect(upscaleProgressState("Upscaling Inf", Number.POSITIVE_INFINITY).percent).toBeNull();
  });

  it("renders the message exactly as the pipeline worded it", () => {
    // The surface quotes the app's own stage lines; nothing is synthesized.
    expect(
      upscaleProgressState("Upscaling 2x with 104px patches", undefined).message,
    ).toBe("Upscaling 2x with 104px patches");
  });
});
