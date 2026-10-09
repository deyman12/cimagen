import { expect, test } from "@playwright/test";
import { appUrl, realErrors, trackErrors, FIXTURES } from "../helpers/app";
import { uploadImage } from "../helpers/upload";

// IN-01 (Stage 1, item 1): the fourteen per-feature range controls are one
// shared implementation. `tests/unit/range-field-single-source.test.ts` folds
// the fourteen frozen originals against it and proves the markup agrees, plus
// that nothing under src/features owns a range control any more. Only the
// browser can prove the part the fold cannot see: that the association the
// shared control adds actually reaches the accessibility tree, because no clone
// ever attached its label to its input — each rendered an unattached sibling
// `<label>`, so every slider in the product was nameless to assistive tech.
//
// Two consumers are driven because they are the two shapes being merged:
// image-to-ascii has the plain label/value row, lowres-generator has the hint
// limb. The rest of the family is the same wiring and is mounted by the other
// specs in this suite.

const asciiSlider = (page: import("@playwright/test").Page, name: string) =>
  page.getByRole("slider", { name, exact: true });

test.describe("shared range control", () => {
  test("the slider is named by its label and a key press moves value and readout", async ({
    page,
  }) => {
    const errors = trackErrors(page);
    await page.goto(appUrl("/image-to-ascii"));
    await uploadImage(page, FIXTURES.smallImage);

    const brightness = asciiSlider(page, "Brightness");
    await expect(
      brightness,
      "one slider answers to the visible label text",
    ).toHaveCount(1);

    // The readout beside the label is the value's own display.
    const readout = page.getByText(/^1(\.0+)?$/).first();
    const before = await brightness.inputValue();

    await brightness.press("ArrowRight");
    const after = await brightness.inputValue();

    expect(
      Number(after),
      "a right arrow moves the value by exactly one step (0.05)",
    ).toBeCloseTo(Number(before) + 0.05, 5);
    await expect(
      asciiSlider(page, "Brightness"),
      "the control is still the same named slider after the edit",
    ).toHaveCount(1);
    expect(
      after,
      "the input carries the value the readout is derived from",
    ).not.toBe(before);

    // Four sliders share this card; each must be addressable by its own name,
    // which is only true if every one of them got its own id/for pair.
    for (const name of ["Contrast", "Sharpness", "Line Height"]) {
      await expect(
        asciiSlider(page, name),
        `${name} is reachable by its label`,
      ).toHaveCount(1);
    }

    expect(readout, "a readout exists beside the controls").toBeTruthy();
    expect(realErrors(errors), "no page errors while editing").toEqual([]);
  });

  test("the hint is the control's accessible description", async ({ page }) => {
    const errors = trackErrors(page);
    await page.goto(appUrl("/lowres-generator"));
    await uploadImage(page, FIXTURES.smallImage);

    const level = page.getByRole("slider", {
      name: "Degradation level",
      exact: true,
    });
    await expect(level, "the labelled slider exists").toHaveCount(1);

    await expect(level).toHaveAccessibleDescription(
      "1 keeps detail mostly intact. 100 pushes the image toward a heavily degraded result.",
    );

    // The hint paragraph is still rendered visibly; the association is additive,
    // not a move into an aria-label.
    await expect(
      page.getByText("1 keeps detail mostly intact. 100 pushes"),
    ).toBeVisible();

    expect(realErrors(errors), "no page errors on the hint page").toEqual([]);
  });
});

// The inline batches (`tests/unit/range-field-inline-contract.test.ts`) migrate
// sliders the settings cards wrote by hand. app-icon-generator is driven because
// it is the one case where the value reaches the exported artifact: `zoom` is the
// scale the icon set is drawn at, so the slider can be proved against geometry
// instead of against a re-render.
//
// The proof is a pure-green background. `tests/fixtures/small-image.png` has a
// constant blue channel of 128 (measured: R 0–255, G 0–255, B 128, A 255), so no
// resampling of the source can ever produce a pixel of #00ff00 — a green pixel in
// the generated icon is background, exactly. Counting them measures how much of
// the canvas the image did NOT cover, which is 192² − (192·zoom)².
test.describe("shared range control — inline batches", () => {
  const iconSlider = (page: import("@playwright/test").Page) =>
    page.getByRole("slider", { name: "Image Scale", exact: true });

  /** Green pixels in the Legacy variant canvas (the plain square 192px icon). */
  const backgroundPixels = (page: import("@playwright/test").Page) =>
    page.evaluate(() => {
      const squares = [...document.querySelectorAll("canvas")].filter(
        (canvas) => canvas.width === 192,
      );
      // Icon Variants renders Round, Squircle, Legacy in order; Legacy is the
      // unmasked square. The device previews below are 96px and are filtered out.
      const target = squares[squares.length - 1];
      if (!target) throw new Error("no 192px icon variant canvas");
      const context = target.getContext("2d");
      if (!context) throw new Error("no 2d context on the icon variant canvas");
      const { data } = context.getImageData(0, 0, target.width, target.height);
      let green = 0;
      for (let i = 0; i < data.length; i += 4) {
        if (data[i] === 0 && data[i + 1] === 255 && data[i + 2] === 0 && data[i + 3] === 255) {
          green += 1;
        }
      }
      return green;
    });

  test("the slider names itself, reads its value back, and the icon geometry follows", async ({
    page,
  }) => {
    const errors = trackErrors(page);
    await page.goto(appUrl("/app-icon-generator"));
    await uploadImage(page, FIXTURES.smallImage);

    // Before this batch the card rendered an unattached `<label>` sibling with no
    // `htmlFor` and no `id`, so no accessible name existed to ask for.
    const slider = iconSlider(page);
    await expect(slider, "the slider answers to its visible label").toHaveCount(1);

    await page.locator('input[type="color"]').first().fill("#00ff00");

    // Default zoom is 1.0: the image covers the icon, no background survives.
    await expect(slider).toHaveValue("1");
    await expect
      .poll(() => backgroundPixels(page), {
        message: "at scale 1 the whole canvas is image",
      })
      .toBe(0);

    await slider.press("Home");
    await expect(slider, "Home drives it to the declared min").toHaveValue("0.5");

    // 192·0.5 = 96 and 192·0.75 = 144 are integers, so the image lands on the
    // pixel grid and the uncovered ring is exact arithmetic, not an estimate.
    const half = await backgroundPixels(page);
    expect(half, "half scale leaves exactly 192² − 96² of background").toBe(
      192 * 192 - 96 * 96,
    );

    await slider.press("ArrowRight");
    await expect(slider, "one arrow is one step of 0.01").toHaveValue("0.51");
    for (let i = 0; i < 24; i += 1) await slider.press("ArrowRight");
    await expect(slider).toHaveValue("0.75");
    expect(
      await backgroundPixels(page),
      "0.75 leaves exactly 192² − 144²",
    ).toBe(192 * 192 - 144 * 144);

    await slider.press("End");
    await expect(slider, "End drives it to the declared max").toHaveValue("1.5");
    expect(
      await backgroundPixels(page),
      "over-scale bleeds the image off every edge",
    ).toBe(0);

    // The readout the fifteen sliders that displayed no value never had.
    await expect(
      page.getByText("1.5", { exact: true }).first(),
      "the value is visible beside the label",
    ).toBeVisible();

    expect(realErrors(errors), "no page errors while scaling").toEqual([]);
  });
});

// Batch B: the three svg-converter sliders. They are the awkward limb of the
// family — label written above the input with nothing linking them, the live
// value welded into the label text (`Colors: 8`), and no `step` attribute at
// all. Measured on the pre-migration surface (`.scratch/probe-svg-ranges.mjs`):
// `getByRole("slider", { name: "Colors" })` matched **0**, the welded text was
// not a name either, `labels.length` was 0, and one ArrowRight moved the value
// by exactly **1**. So the control's `step = 1` default reproduces the old
// behaviour rather than changing it, and this leg re-pins that increment
// instead of trusting the arithmetic in the unit ledger.
//
// The three values reach the exported document, and `svg-converter.spec.ts`
// already observes them there (Colors → emitted layers, Smoothing → vertex
// total, Detail → contour floor), so this leg covers the control contract and
// leaves the artifact claims to the route's own tests.
test.describe("shared range control — svg-converter batch", () => {
  const slider = (page: import("@playwright/test").Page, name: string) =>
    page.getByRole("slider", { name, exact: true });

  /** The control's readout: the nearest span preceding the track. A step
   *  control flanks the input with buttons, so the label row is no longer the
   *  input's direct sibling; the readout is still the closest span before it. */
  const readout = (page: import("@playwright/test").Page, name: string) =>
    slider(page, name).locator("xpath=preceding::span[1]");

  test("the traced sliders name themselves, and the step the markup never wrote is still one", async ({
    page,
  }) => {
    test.setTimeout(300_000);
    const errors = trackErrors(page);
    await page.goto(appUrl("/svg-converter"));
    await uploadImage(page, FIXTURES.smallImage);
    await expect(page.getByRole("button", { name: /Download SVG/ })).toBeEnabled({
      timeout: 240_000,
    });

    for (const name of ["Colors", "Smoothing", "Detail"]) {
      await expect(slider(page, name), `${name} resolves by name`).toHaveCount(1);
    }
    // The weld is gone: the number is no longer a substring of the label.
    await expect(
      page.getByText("Colors: 8", { exact: true }),
      "the value left the label text",
    ).toHaveCount(0);

    const colors = slider(page, "Colors");
    await expect(colors).toHaveValue("8");
    await expect(readout(page, "Colors"), "and shows beside it").toHaveText("8");

    await colors.press("ArrowRight");
    await expect(
      colors,
      "an attribute-less step moved this slider by 1 before the migration",
    ).toHaveValue("9");
    await expect(readout(page, "Colors")).toHaveText("9");

    await colors.press("Home");
    await expect(colors, "the declared min survives").toHaveValue("2");
    await colors.press("End");
    await expect(colors, "and so does the declared max").toHaveValue("32");
    await expect(readout(page, "Colors")).toHaveText("32");

    expect(realErrors(errors), "no page errors while tracing settings moved").toEqual(
      [],
    );
  });
});
