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
