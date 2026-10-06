import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import { appUrl, FIXTURES, realErrors, trackErrors } from "../helpers/app";
import { uploadImage } from "../helpers/upload";
import { expectDownload } from "../helpers/downloads";

// C3 — the three export handlers that used to reject into the click handler
// with no catch (html-to-image, ansi, ascii) must surface an encode failure in
// the page's own error banner. The failure driven here is the real one:
// `exportCanvasToBlob` rejects when `canvas.toBlob` hands the browser back a
// null blob — "Failed to export as PNG. The format may not be supported by
// your browser." (src/shared/lib/exportImage.ts:36). A fresh canvas never
// yields null in Chromium, so the browser's null verdict is induced: the
// prototype is wrapped defensively, and the wrap only reports null once the
// page flips `__forceNullBlob` — armed after the preview has settled, so the
// app's own render pipelines run unmodified and only the export click meets
// the stubbed verdict.

const SHARED_PNG_FAILURE =
  "Failed to export as PNG. The format may not be supported by your browser.";

async function installNullBlobGate(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.toBlob;
    HTMLCanvasElement.prototype.toBlob = function (
      this: HTMLCanvasElement,
      callback: BlobCallback,
      ...rest: unknown[]
    ) {
      const armed = (
        window as unknown as { __forceNullBlob?: boolean }
      ).__forceNullBlob;
      if (armed) {
        callback(null);
        return;
      }
      return original.call(
        this,
        callback,
        ...(rest as [string?, number?]),
      );
    } as typeof HTMLCanvasElement.prototype.toBlob;
  });
}

async function armNullBlob(page: Page): Promise<void> {
  await page.evaluate(() => {
    (window as unknown as { __forceNullBlob?: boolean }).__forceNullBlob = true;
  });
}

/**
 * The failure log is deliberate (`console.error(exportError)` in the catch),
 * so the healthy-page assertion is not "no errors" but "exactly the one this
 * arm caused, and never an unhandled rejection" — before C3 the same click
 * produced no banner and an `Uncaught (in promise)` instead.
 */
function expectOnlyTheExpectedLog(errors: string[]): void {
  const errs = realErrors(errors);
  expect(
    errs.filter((e) => e.startsWith("pageerror")),
    `unhandled page errors: ${errs.join(" | ")}`,
  ).toEqual([]);
  expect(errs.length, errs.join(" | ")).toBe(1);
  expect(errs[0]).toContain("Failed to export as PNG");
}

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
    await armNullBlob(page);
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
    await page.evaluate(() => {
      (window as unknown as { __forceNullBlob?: boolean }).__forceNullBlob =
        false;
    });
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

    expectOnlyTheExpectedLog(errors);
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

    await armNullBlob(page);
    await button.click();
    await expect(page.getByText(SHARED_PNG_FAILURE)).toBeVisible({
      timeout: 30_000,
    });
    expect(downloads).toEqual([]);

    expectOnlyTheExpectedLog(errors);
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

    await armNullBlob(page);
    await button.click();
    await expect(page.getByText(SHARED_PNG_FAILURE)).toBeVisible({
      timeout: 30_000,
    });
    expect(downloads).toEqual([]);

    expectOnlyTheExpectedLog(errors);
  });
});
