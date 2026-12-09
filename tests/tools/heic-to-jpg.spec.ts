import { expect, test } from "@playwright/test";
import { appUrl, FIXTURES, realErrors, trackErrors } from "../helpers/app";
import { downloadBytes, fingerprintImage } from "../helpers/artifact";

/**
 * The per-tool contract for `/heic-to-jpg`.
 *
 * The tool's promise is a faithful decode: the HEIC fixture is a 128 x 128
 * photo, so the JPG export must measure 128 x 128 — a decoder that
 * substituted a thumbnail or a placeholder would fail the number. A file
 * that is not a HEIC at all must land on the honest error state instead
 * of a silent blank.
 */

test.describe("heic-to-jpg: the tool surface", () => {
  test("a HEIC photo decodes and exports at its own size", async ({ page }) => {
    test.setTimeout(150_000);
    const errors = trackErrors(page);
    await page.goto(appUrl("/heic-to-jpg"), {
      waitUntil: "domcontentloaded",
    });
    await expect(
      page.getByText("Upload a HEIC or HEIF photo to convert it"),
    ).toBeVisible({ timeout: 20_000 });

    await page.locator('input[type="file"]').setInputFiles(FIXTURES.heicPhoto);
    const jpgButton = page.getByRole("button", { name: "JPG", exact: true });
    await expect(jpgButton).toBeEnabled({ timeout: 60_000 });
    await expect(page.getByText("128 × 128")).toBeVisible();

    const jpg = await downloadBytes(page, () => jpgButton.click(), {
      extension: "jpg",
    });
    expect(jpg.suggestedFilename).toBe("photo.jpg");
    const print = await fingerprintImage(page, jpg.bytes);
    expect([print.width, print.height]).toEqual([128, 128]);

    expect(realErrors(errors), "no console or network failures").toEqual([]);
  });

  test("an undecodable file lands on the error state", async ({ page }) => {
    test.setTimeout(150_000);
    const errors = trackErrors(page);
    await page.goto(appUrl("/heic-to-jpg"), {
      waitUntil: "domcontentloaded",
    });
    await page.locator('input[type="file"]').setInputFiles({
      name: "broken.heic",
      mimeType: "image/heic",
      buffer: Buffer.from("this is not a heic file"),
    });
    await expect(
      page.getByText(/could not be decoded/),
    ).toBeVisible({ timeout: 60_000 });
    // The decode failure is logged by the feature on purpose, so this
    // test asserts the visible error state only, not a clean console.
    void errors;
  });
});
