import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import { appUrl, realErrors, trackErrors } from "../helpers/app";

// C1 regression, html-to-image slice. `exportCapture` awaits `downloadCanvas`
// (canvas.toBlob is async) with no synchronous guard, so two clicks that land
// before the first blob resolves start two full-resolution encode pipelines and
// deliver two files. Measured at 3c1ae6b: both clicks in one `evaluate` produced
// `html_capture_1790708224.png` twice. The second name is what a browser then
// saves as `…(1).png` — a duplicate the user did not ask for, encoded twice.
//
// Both clicks are dispatched inside a single `page.evaluate` with no
// actionability wait between them. Waiting is not an option here: the export
// button is never disabled during an export (`disabled={!capturedCanvas}` only),
// so any settled-state click is a legitimate re-export by design.

async function settledCanvas(page: Page): Promise<void> {
  let last = "";
  let stable = 0;
  await expect
    .poll(
      async () => {
        const dims = await page.evaluate(() => {
          const canvas = document.querySelector("canvas");
          return canvas ? `${canvas.width}x${canvas.height}` : "none";
        });
        if (dims === last) {
          stable += 1;
        } else {
          stable = 0;
          last = dims;
        }
        return stable >= 3 ? last : "pending";
      },
      { timeout: 120_000, message: "preview canvas settled" },
    )
    .not.toBe("pending");
}

test.describe("html-to-image export concurrency", () => {
  test("a same-task double click delivers one file", async ({ page }) => {
    test.setTimeout(180_000);
    const errors = trackErrors(page);

    await page.goto(appUrl("/html-to-image"));
    await page.locator("textarea").fill(
      '<div style="width:300px;height:300px;background:#ff0000"></div>',
    );
    await settledCanvas(page);

    const names: string[] = [];
    page.on("download", (download) => names.push(download.suggestedFilename()));

    await page.evaluate(() => {
      const button = [...document.querySelectorAll("button")].find(
        (candidate) => (candidate.textContent || "").trim() === "PNG",
      );
      if (!button) throw new Error("PNG export button disappeared");
      button.click();
      button.click();
    });

    // Settle the download stream instead of polling for `=== 1`: over-delivery
    // must read as the count it produced, not as a timeout that looks like
    // slowness.
    let last = -1;
    let quietFor = 0;
    let waited = 0;
    while (quietFor < 3_000 && waited < 60_000) {
      await page.waitForTimeout(250);
      waited += 250;
      if (names.length === last) {
        quietFor += 250;
      } else {
        quietFor = 0;
        last = names.length;
      }
    }

    expect(
      names.length,
      `settled after ${last} download(s): ${names.join(", ")}`,
    ).toBe(1);
    expect(names[0]).toMatch(/^html_capture_\d+\.png$/);

    expect(realErrors(errors)).toEqual([]);
  });
});
