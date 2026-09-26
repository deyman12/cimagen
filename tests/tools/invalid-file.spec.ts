import { expect, test } from "@playwright/test";
import { appUrl, realErrors, trackErrors, FIXTURES } from "../helpers/app";
import { uploadImage } from "../helpers/upload";

// Negative path: a non-image file must produce an inline, actionable error
// and leave the tool fully usable — a subsequent valid upload must still
// produce results (the UI must not wedge after rejection).

test.describe("invalid input handling", () => {
  test("non-image rejected with inline error; valid upload still works", async ({
    page,
  }) => {
    test.setTimeout(120_000);
    const errors = trackErrors(page);
    await page.goto(appUrl("/color-palette-extractor"));

    await uploadImage(page, FIXTURES.invalidText);
    await expect(
      page.getByText(/valid image file/i),
      "inline validation error",
    ).toBeVisible({ timeout: 15_000 });

    // Still usable: same page, real image, normal result.
    await uploadImage(page, FIXTURES.sampleOcr);
    await expect(
      page.getByText(/#[0-9a-f]{6}/i).first(),
      "tool recovers after rejected file",
    ).toBeVisible({ timeout: 30_000 });
    await expect(page.getByText(/valid image file/i)).toBeHidden();

    expect(realErrors(errors)).toEqual([]);
  });
});
