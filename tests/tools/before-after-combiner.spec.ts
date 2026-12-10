import { expect, test } from "@playwright/test";
import { appUrl, FIXTURES, realErrors, trackErrors } from "../helpers/app";
import { downloadBytes, fingerprintImage } from "../helpers/artifact";

/**
 * The per-tool contract for `/before-after-combiner`.
 *
 * The tool's promise is geometry: both images are cropped to the before
 * image's cell, and the canvas is the cells plus the gap. The 128 × 128
 * fixture as the before image at the default 16px gap must export
 * 304 × 160 side by side (2 cells + 3 gaps wide, 1 cell + 2 gaps tall)
 * and exactly one cell, 128 × 128, in split view. The two file inputs are
 * always present in before/after order, so the uploads address them by
 * position.
 */

test.describe("before-after-combiner: the tool surface", () => {
  test("the export is the planned size side by side and in split view", async ({
    page,
  }) => {
    test.setTimeout(150_000);
    const errors = trackErrors(page);
    await page.goto(appUrl("/before-after-combiner"), {
      waitUntil: "domcontentloaded",
    });
    await expect(page.getByText("before-after-preview")).toBeVisible({
      timeout: 20_000,
    });

    const inputs = page.locator('input[type="file"]');
    await inputs.nth(0).setInputFiles(FIXTURES.smallImage);
    await inputs.nth(1).setInputFiles(FIXTURES.textImage);
    const pngButton = page.getByRole("button", { name: "PNG", exact: true });
    await expect(pngButton).toBeEnabled({ timeout: 30_000 });

    const sideBySide = await downloadBytes(page, () => pngButton.click(), {
      extension: "png",
    });
    const sidePrint = await fingerprintImage(page, sideBySide.bytes);
    expect([sidePrint.width, sidePrint.height]).toEqual([304, 160]);

    await page.getByRole("button", { name: "Split View", exact: true }).click();
    await expect(pngButton).toBeEnabled({ timeout: 30_000 });
    const split = await downloadBytes(page, () => pngButton.click(), {
      extension: "png",
    });
    const splitPrint = await fingerprintImage(page, split.bytes);
    expect([splitPrint.width, splitPrint.height]).toEqual([128, 128]);

    expect(realErrors(errors), "no console or network failures").toEqual([]);
  });
});
