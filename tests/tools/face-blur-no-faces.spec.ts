import { expect, test } from "@playwright/test";
import { appUrl, autoDownloadModels, realErrors, trackErrors, FIXTURES } from "../helpers/app";
import { uploadImage } from "../helpers/upload";

// The zero-face path is reachable on purpose — the shipped anime sample has no
// detectable faces (see tests/tools/face-blur.spec.ts). Before B8-4 it produced
// nothing but a "0 detected" chip, so the user could not tell an empty result
// from a detector that is still running.

test.describe("face blur with no detectable faces", () => {
  test("explains the empty result instead of going silent", async ({ page }) => {
    test.setTimeout(180_000);
    const errors = trackErrors(page);
    await page.goto(appUrl("/face-blur"));
    const consent = autoDownloadModels(page);
    await uploadImage(page, FIXTURES.textImage);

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
