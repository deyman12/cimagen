import { expect, test } from "@playwright/test";
import { appUrl, realErrors, trackErrors } from "../helpers/app";
import { uploadImage } from "../helpers/upload";
import { expectDownload } from "../helpers/downloads";
import { FIXTURES } from "../helpers/app";

// Background removal runs MediaPipe (model from CDN on first use) inside a
// typed worker client; PNG export must produce a real image. The page gains
// a SECOND file input once "image" background mode is selected — which is
// exactly why uploads go through the visible trigger, never an input index.

test.describe("background remover", () => {
  test("upload -> worker result -> PNG export", async ({ page }) => {
    test.setTimeout(180_000);
    const errors = trackErrors(page);
    await page.goto(appUrl("/background-remover"));
    await uploadImage(page, FIXTURES.sampleBefore);

    const exportPng = page.getByRole("button", { name: "PNG", exact: true });
    await expect(exportPng, "processing completes and export enables")
      .toBeEnabled({ timeout: 120_000 });

    await expectDownload(page, () => exportPng.click(), { extension: "png" });
    expect(realErrors(errors)).toEqual([]);
  });
});
