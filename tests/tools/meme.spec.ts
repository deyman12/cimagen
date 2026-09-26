import { expect, test } from "@playwright/test";
import { appUrl, realErrors, trackErrors, FIXTURES } from "../helpers/app";
import { uploadImage } from "../helpers/upload";
import { expectDownload } from "../helpers/downloads";

// The meme editor only mounts its toolbar once a template exists; uploading
// a custom image is the deterministic template path (built-in template
// images depend on remote/content assets and are covered by route smoke).

test.describe("meme generator", () => {
  test("upload template -> add text -> PNG export", async ({ page }) => {
    test.setTimeout(120_000);
    const errors = trackErrors(page);
    await page.goto(appUrl("/meme-generator"));
    await uploadImage(page, FIXTURES.smallImage, {
      triggerName: "^Upload Your Image$",
    });

    await expect(
      page.getByRole("button", { name: "Add Text Layer" }),
    ).toBeVisible({ timeout: 30_000 });
    await page.getByRole("button", { name: "Add Text Layer" }).click();

    const exportPng = page.getByRole("button", { name: "PNG", exact: true });
    await expectDownload(page, () => exportPng.click(), {
      extension: "png",
    });

    expect(realErrors(errors)).toEqual([]);
  });
});
