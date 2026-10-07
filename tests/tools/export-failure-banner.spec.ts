import { expect, test } from "@playwright/test";
import { appUrl, FIXTURES, trackErrors } from "../helpers/app";
import { uploadImage } from "../helpers/upload";
import { expectDownload } from "../helpers/downloads";
import {
  expectOnlyTheExpectedLog,
  installNullBlobGate,
  setNullBlobGate,
} from "../helpers/encodeFailure";

// C3 — the three export handlers that used to reject into the click handler
// with no catch (html-to-image, ansi, ascii) must surface an encode failure in
// the page's own error banner. The failure driven here is the real one:
// `exportCanvasToBlob` rejects when `canvas.toBlob` hands the browser back a
// null blob — "Failed to export as PNG. The format may not be supported by
// your browser." (src/shared/lib/exportImage.ts:36). A fresh canvas never
// yields null in Chromium, so the browser's null verdict is induced by
// `tests/helpers/encodeFailure.ts`, armed only after the preview has settled:
// the app's own render pipelines then run unmodified and only the export click
// meets the stubbed verdict.

const SHARED_PNG_FAILURE =
  "Failed to export as PNG. The format may not be supported by your browser.";

test.describe("a failed encode reaches the tool's error banner", () => {
  test("html-to-image: banner on failure, cleared by the next attempt", async ({
    page,
  }) => {
    test.setTimeout(180_000);
    const errors = trackErrors(page);
    await installNullBlobGate(page);

    await page.goto(appUrl("/html-to-image"));
    await page.getByLabel("HTML Markup").fill(
      '<div style="width:300px;height:300px;background:#ff0000"></div>',
    );

    const pngButton = page.getByRole("button", { name: "PNG", exact: true });
    await expect(pngButton, "capture unlocked the export").toBeEnabled({
      timeout: 120_000,
    });

    const downloads: string[] = [];
    page.on("download", (d) => downloads.push(d.suggestedFilename()));

    // Attempt 1: the browser hands the encoder a null blob.
    await setNullBlobGate(page, true);
    await pngButton.click();
    await expect(
      page.getByText(SHARED_PNG_FAILURE),
      "the failure names itself in the banner",
    ).toBeVisible({ timeout: 30_000 });
    expect(downloads, "no file may be delivered").toEqual([]);

    // D5: all error surfaces are one shared component now, and `role="alert"`
    // is its single behavior delta — the failure must be announced, not only
    // painted. The alert is unique on the page (StatusAnnouncer is
    // role="status"), so the text has to land inside that one region.
    await expect(
      page.getByRole("alert"),
      "the banner is an announced alert region",
    ).toHaveText(SHARED_PNG_FAILURE);

    // Attempt 2 on a healthy encoder: the stale banner must clear when the
    // new attempt is claimed, and the file must arrive.
    await setNullBlobGate(page, false);
    const download = await expectDownload(page, () => pngButton.click(), {
      extension: "png",
    });
    expect(download.suggestedFilename()).toMatch(/^html_capture_\d+\.png$/);
    await expect(
      page.getByText(SHARED_PNG_FAILURE),
      "stale banner cleared by the new attempt",
    ).toHaveCount(0);
    await expect(
      page.getByRole("alert"),
      "the alert region goes with the banner",
    ).toHaveCount(0);

    expectOnlyTheExpectedLog(errors, SHARED_PNG_FAILURE);
  });

  test("ansi: 'Download PNG Preview' failure reaches the banner", async ({
    page,
  }) => {
    test.setTimeout(180_000);
    const errors = trackErrors(page);
    await installNullBlobGate(page);

    await page.goto(appUrl("/image-to-ansi-art"));
    await uploadImage(page, FIXTURES.smallImage);

    const button = page.getByRole("button", {
      name: "Download PNG Preview",
      exact: true,
    });
    await expect(button, "preview unlocked the export").toBeEnabled({
      timeout: 90_000,
    });

    const downloads: string[] = [];
    page.on("download", (d) => downloads.push(d.suggestedFilename()));

    await setNullBlobGate(page, true);
    await button.click();
    await expect(page.getByText(SHARED_PNG_FAILURE)).toBeVisible({
      timeout: 30_000,
    });
    expect(downloads).toEqual([]);

    expectOnlyTheExpectedLog(errors, SHARED_PNG_FAILURE);
  });

  test("ascii: the PNG format button's failure reaches the banner", async ({
    page,
  }) => {
    test.setTimeout(180_000);
    const errors = trackErrors(page);
    await installNullBlobGate(page);

    await page.goto(appUrl("/image-to-ascii"));
    await uploadImage(page, FIXTURES.smallImage);

    const button = page.getByRole("button", { name: "PNG", exact: true });
    await expect(button, "preview unlocked the export").toBeEnabled({
      timeout: 90_000,
    });

    const downloads: string[] = [];
    page.on("download", (d) => downloads.push(d.suggestedFilename()));

    await setNullBlobGate(page, true);
    await button.click();
    await expect(page.getByText(SHARED_PNG_FAILURE)).toBeVisible({
      timeout: 30_000,
    });
    expect(downloads).toEqual([]);

    expectOnlyTheExpectedLog(errors, SHARED_PNG_FAILURE);
  });
});
