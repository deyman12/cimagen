import { expect, test } from "@playwright/test";
import {
  appUrl,
  autoDownloadModels,
  FIXTURES,
  realErrors,
  trackErrors,
} from "../helpers/app";
import { downloadBytes, fingerprintImage } from "../helpers/artifact";

/**
 * The per-tool contract for `/passport-photo-maker`.
 *
 * The tool's promise is print geometry on top of the background remover's
 * own pipeline: the default 3 × 4 cm preset exports at exactly
 * 354 × 472 px (300 DPI), and the print sheet is a 4R page at
 * 1181 × 1772 px. The background run goes through the same consent gate
 * as `/background-remover` — the balanced DeepLab model is only fetched
 * after the dialog — so the spec drains at least one consent, like the
 * remover's own spec.
 */

test.describe("passport-photo-maker: the tool surface", () => {
  test("upload -> consented background replacement -> print-size exports", async ({
    page,
  }) => {
    test.setTimeout(240_000);
    const errors = trackErrors(page);
    await page.goto(appUrl("/passport-photo-maker"), {
      waitUntil: "domcontentloaded",
    });
    await expect(
      page.getByText("Upload a portrait photo to make a pas foto"),
    ).toBeVisible({ timeout: 20_000 });

    const consent = autoDownloadModels(page);
    await page
      .locator('input[type="file"]')
      .setInputFiles(FIXTURES.sampleBefore);

    const pngButton = page.getByRole("button", { name: "PNG", exact: true });
    await expect(pngButton, "background replacement completes and export enables")
      .toBeEnabled({ timeout: 180_000 });

    const single = await downloadBytes(page, () => pngButton.click(), {
      extension: "png",
    });
    const singlePrint = await fingerprintImage(page, single.bytes);
    expect([singlePrint.width, singlePrint.height]).toEqual([354, 472]);

    const sheetButton = page.getByRole("button", {
      name: "Print sheet (4R) PNG",
      exact: true,
    });
    await expect(sheetButton).toBeEnabled();
    const sheet = await downloadBytes(page, () => sheetButton.click(), {
      extension: "png",
    });
    const sheetPrint = await fingerprintImage(page, sheet.bytes);
    expect([sheetPrint.width, sheetPrint.height]).toEqual([1181, 1772]);

    expect(
      await consent.drain(),
      "the run reached the consent gate before it reached the model",
    ).toBeGreaterThan(0);
    expect(realErrors(errors), "no console or network failures").toEqual([]);
  });
});
