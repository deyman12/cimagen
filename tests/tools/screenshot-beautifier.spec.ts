import { expect, test } from "@playwright/test";
import { appUrl, FIXTURES, realErrors, trackErrors } from "../helpers/app";
import { downloadBytes, fingerprintImage } from "../helpers/artifact";

/**
 * The per-tool contract for `/screenshot-beautifier`.
 *
 * The tool's promise is geometry: the export is the image plus the padding
 * on every side, multiplied by the export scale. The 128 × 128 fixture at
 * the default 80px padding must export 288 × 288 at 1x and 576 × 576 at
 * 2x; a renderer that padded only two sides, or scaled the preview instead
 * of re-rendering, fails both numbers.
 */

test.describe("screenshot-beautifier: the tool surface", () => {
  test("the export is the padded size at 1x and doubles at 2x", async ({
    page,
  }) => {
    test.setTimeout(150_000);
    const errors = trackErrors(page);
    await page.goto(appUrl("/screenshot-beautifier"), {
      waitUntil: "domcontentloaded",
    });
    await expect(
      page.getByText("Upload a screenshot to place it on a styled backdrop"),
    ).toBeVisible({ timeout: 20_000 });

    await page
      .locator('input[type="file"]')
      .setInputFiles(FIXTURES.smallImage);
    const pngButton = page.getByRole("button", { name: "PNG", exact: true });
    await expect(pngButton).toBeEnabled({ timeout: 30_000 });

    const oneX = await downloadBytes(page, () => pngButton.click(), {
      extension: "png",
    });
    const oneXPrint = await fingerprintImage(page, oneX.bytes);
    expect([oneXPrint.width, oneXPrint.height]).toEqual([288, 288]);

    await page.getByRole("button", { name: "2x", exact: true }).click();
    await expect(pngButton).toBeEnabled({ timeout: 30_000 });
    const twoX = await downloadBytes(page, () => pngButton.click(), {
      extension: "png",
    });
    const twoXPrint = await fingerprintImage(page, twoX.bytes);
    expect([twoXPrint.width, twoXPrint.height]).toEqual([576, 576]);

    expect(realErrors(errors), "no console or network failures").toEqual([]);
  });
});
