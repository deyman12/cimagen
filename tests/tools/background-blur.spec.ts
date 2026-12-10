import fs from "node:fs";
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
 * The per-tool contract for `/background-blur`.
 *
 * The tool's promise is the portrait composite on top of the background
 * remover's own pipeline: the export keeps the source photo's dimensions
 * (the segmentation result is composed at its own size) with the subject
 * sharp over a blurred background. The segmentation run goes through
 * the same consent gate as `/background-remover`, so the spec drains at
 * least one consent, like the passport maker's spec.
 */

test.describe("background-blur: the tool surface", () => {
  test("upload -> consented segmentation -> same-size export", async ({
    page,
  }) => {
    test.setTimeout(240_000);
    const errors = trackErrors(page);
    await page.goto(appUrl("/background-blur"), {
      waitUntil: "domcontentloaded",
    });
    await expect(
      page.getByText("Upload a portrait to blur its background"),
    ).toBeVisible({ timeout: 20_000 });

    const consent = autoDownloadModels(page);
    await page
      .locator('input[type="file"]')
      .setInputFiles(FIXTURES.sampleBefore);

    const pngButton = page.getByRole("button", { name: "PNG", exact: true });
    await expect(pngButton, "segmentation completes and export enables")
      .toBeEnabled({ timeout: 180_000 });

    const png = await downloadBytes(page, () => pngButton.click(), {
      extension: "png",
    });
    const print = await fingerprintImage(page, png.bytes);
    const before = await fingerprintImage(
      page,
      fs.readFileSync(FIXTURES.sampleBefore),
      "image/jpeg",
    );
    expect([print.width, print.height]).toEqual([before.width, before.height]);

    expect(
      await consent.drain(),
      "the run reached the consent gate before it reached the model",
    ).toBeGreaterThan(0);
    expect(realErrors(errors), "no console or network failures").toEqual([]);
  });
});
