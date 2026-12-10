import { expect, test } from "@playwright/test";
import { appUrl, realErrors, trackErrors } from "../helpers/app";
import { downloadBytes, fingerprintImage } from "../helpers/artifact";

/**
 * The per-tool contract for `/barcode-generator`.
 *
 * The geometry is the promise: at the default 3px module width, a
 * CODE128 for "ABC" is 68 modules plus 20 of quiet zone — a 264 × 128
 * PNG with the text band — and an EAN-13 is 95 modules plus 18 of
 * quiet zone, 339 wide. A wrong EAN check digit must surface the
 * validation message and keep the export disabled.
 */

test.describe("barcode-generator: the tool surface", () => {
  test("code128 and ean-13 exports carry the planned geometry", async ({
    page,
  }) => {
    test.setTimeout(120_000);
    const errors = trackErrors(page);
    await page.goto(appUrl("/barcode-generator"), {
      waitUntil: "domcontentloaded",
    });
    await expect(page.getByText("barcode-preview")).toBeVisible({
      timeout: 20_000,
    });

    const input = page.locator("#barcode-generator-text");
    const pngButton = page.getByRole("button", { name: "PNG", exact: true });

    await input.fill("ABC");
    await expect(pngButton).toBeEnabled();
    const code128 = await downloadBytes(page, () => pngButton.click(), {
      extension: "png",
    });
    const code128Print = await fingerprintImage(page, code128.bytes);
    expect([code128Print.width, code128Print.height]).toEqual([264, 128]);

    await page.getByRole("button", { name: "EAN-13", exact: true }).click();
    await input.fill("590123412345");
    await expect(page.getByText("5901234123457").first()).toBeVisible();
    const ean = await downloadBytes(page, () => pngButton.click(), {
      extension: "png",
    });
    const eanPrint = await fingerprintImage(page, ean.bytes);
    expect([eanPrint.width, eanPrint.height]).toEqual([339, 128]);

    await input.fill("5901234123458");
    await expect(page.getByText(/Check digit mismatch/)).toBeVisible();
    await expect(pngButton).toBeDisabled();

    expect(realErrors(errors), "no console or network failures").toEqual([]);
  });
});
