import { expect, test } from "@playwright/test";
import { appUrl, realErrors, trackErrors, FIXTURES } from "../helpers/app";
import { uploadImage } from "../helpers/upload";
import { expectDownload } from "../helpers/downloads";

// App icon generation is local canvas work + JSZip packaging; the ZIP
// download is validated by magic bytes, not by unpacking.

test.describe("app icon generator", () => {
  test("upload -> ZIP export with icon set", async ({ page }) => {
    test.setTimeout(120_000);
    const errors = trackErrors(page);
    await page.goto(appUrl("/app-icon-generator"));
    await uploadImage(page, FIXTURES.smallImage);

    const downloadZip = page.getByRole("button", { name: "Download ZIP" });
    await expect(downloadZip).toBeEnabled({ timeout: 60_000 });
    await expectDownload(page, () => downloadZip.click(), {
      extension: "zip",
    });

    expect(realErrors(errors)).toEqual([]);
  });
});
