import { expect, test } from "@playwright/test";
import { appUrl, autoDownloadModels, realErrors, trackErrors, FIXTURES } from "../helpers/app";
import { uploadImage } from "../helpers/upload";

// The zero-face path is reachable on purpose. The fixture is a photograph of a
// blank ruled page: measured through the shipped pipeline at the product default
// cut-off it reports 0 boxes on all three tiers, which is what keeps this an
// empty-result test rather than an over-detection one. (The previous fixture,
// text-image.png, now yields one 0.373 box on the default 2x2 tier — QS-1's
// tiling trades faceless-image false positives for group-photo recall, and that
// box is the cost, recorded in reports/131.) Before B8-4 a zero result produced
// nothing but a "0 detected" chip, so the user could not tell an empty result
// from a detector that is still running.

test.describe("face blur with no detectable faces", () => {
  test("explains the empty result instead of going silent", async ({ page }) => {
    test.setTimeout(180_000);
    const errors = trackErrors(page);
    await page.goto(appUrl("/face-blur"));
    const consent = autoDownloadModels(page);
    await uploadImage(page, FIXTURES.gpsImage);

    await expect(page.getByText(/No faces detected\. Try a clearer/)).toBeVisible(
      { timeout: 120_000 },
    );
    await expect(page.getByText(/^0 detected$/)).toBeVisible();
    await expect(
      page.getByRole("button", { name: "PNG", exact: true }),
    ).toBeDisabled();

    // An honest empty result still ran a real detector, which the user agreed to.
    expect(await consent.drain()).toBeGreaterThan(0);
    expect(realErrors(errors)).toEqual([]);
  });
});
