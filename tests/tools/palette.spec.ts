import { expect, test } from "@playwright/test";
import { appUrl, realErrors, trackErrors } from "../helpers/app";
import { uploadImage } from "../helpers/upload";
import { expectDownload } from "../helpers/downloads";
import { FIXTURES } from "../helpers/app";

// Palette runs extraction in a dedicated Web Worker; this is the proven
// Phase 23 flow: upload -> worker result -> swatches -> TXT/JSON exports.

test.describe("color palette extractor", () => {
  test("upload -> palette -> TXT + JSON downloads", async ({ page }) => {
    test.setTimeout(120_000);
    const errors = trackErrors(page);
    await page.goto(appUrl("/color-palette-extractor"));
    await uploadImage(page, FIXTURES.sampleOcr);

    await expect(
      page.getByText(/#[0-9a-f]{6}/i).first(),
      "hex swatches appear",
    ).toBeVisible({ timeout: 30_000 });

    await expectDownload(
      page,
      () => page.getByRole("button", { name: "Download TXT" }).click(),
      { extension: "txt" },
    );
    await expectDownload(
      page,
      () => page.getByRole("button", { name: "Download JSON" }).click(),
      { extension: "json" },
    );
    expect(realErrors(errors)).toEqual([]);
  });
});
