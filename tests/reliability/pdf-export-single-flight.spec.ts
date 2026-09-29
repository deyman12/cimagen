import { expect, test } from "@playwright/test";
import { appUrl, FIXTURES, realErrors, trackErrors } from "../helpers/app";

// C1 regression, PDF slice. `handleExport` guards only `images.length`; the
// button's other protection is the state-derived `disabled`, which DEFECT-ICO-1
// proved cannot reject a click that lands before React commits. Measured at
// 01ce402 with two clicks dispatched in one evaluate: two documents arrived
// 1 ms apart (`images_<t>.pdf`, `images_<t+1>.pdf`) — a duplicate download
// rather than data loss, but the same missing-lock class. A second export must
// be refused while one is in flight.
test.describe("pdf converter export concurrency", () => {
  test("a double click produces exactly one PDF", async ({ page }) => {
    test.setTimeout(180_000);
    const errors = trackErrors(page);

    await page.goto(appUrl("/pdf-converter"));
    await page
      .locator('input[type="file"]')
      .first()
      .setInputFiles([FIXTURES.textImage, FIXTURES.smallImage]);

    const button = page.getByRole("button", { name: /Download PDF/ });
    await expect(button).toBeEnabled({ timeout: 30_000 });

    const names: string[] = [];
    page.on("download", (download) => names.push(download.suggestedFilename()));

    // Both clicks deliberately land while the button is still enabled in the
    // DOM — `isProcessing` has not committed. That window is the defect.
    await page.evaluate(() => {
      const find = () =>
        [...document.querySelectorAll("button")].find((b) =>
          /Download PDF/.test(b.textContent || ""),
        );
      const exportButton = find();
      if (!exportButton) {
        throw new Error("export button disappeared");
      }
      exportButton.click();
      exportButton.click();
    });

    // Settle the download stream, then count. Asserting an exact count with a
    // polling matcher would fail by timeout against an over-delivering bug.
    let last = -1;
    let quietFor = 0;
    let waited = 0;
    while (quietFor < 3_000 && waited < 30_000) {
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
      `settled after ${names.length} download(s): ${names.join(", ")}`,
    ).toBe(1);
    await expect(button, "exports unlock after completion").toBeEnabled({
      timeout: 10_000,
    });
    expect(realErrors(errors)).toEqual([]);
  });
});
