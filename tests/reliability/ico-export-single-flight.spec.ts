import { expect, test } from "@playwright/test";
import { appUrl, realErrors, trackErrors, FIXTURES } from "../helpers/app";
import { uploadImage } from "../helpers/upload";

// C1 regression, ICO slice. The export loop fires one anchor-click per size and
// the guard was `isProcessing` state — which cannot reject a second click that
// lands before React commits, because that click's handler still reads the
// pre-export render closure. Measured at a3be5b1 (three identical runs): the
// 6-size set exported as two interleaved pipelines, 10 downloads arrived and
// `text-image_256x256.ico` was one of the files never delivered. A silent
// missing icon in the set is the user-visible cost, so the contract is: a
// same-task double click produces the size set once.
//
// The double click is dispatched inside one `page.evaluate`, with no
// actionability wait between the two `click()` calls — waiting would let React
// disable the button and would then measure "the user clicked twice on purpose",
// which is legitimate and re-exports.
test.describe("ico converter export concurrency", () => {
  test("a same-task double click exports the size set exactly once", async ({
    page,
  }) => {
    test.setTimeout(180_000);
    const errors = trackErrors(page);
    const sizes = [16, 32, 48, 64, 128, 256];

    await page.goto(appUrl("/ico-converter"));
    await uploadImage(page, FIXTURES.textImage);
    const exportButton = page.getByRole("button", { name: /Download ICOs/ });
    await expect(exportButton, "crop completes and export enables").toBeEnabled({
      timeout: 60_000,
    });

    const names: string[] = [];
    page.on("download", (download) => names.push(download.suggestedFilename()));

    await page.evaluate(() => {
      const find = () =>
        [...document.querySelectorAll("button")].find((button) =>
          /Download ICOs/.test(button.textContent || ""),
        );
      const button = find();
      if (!button) throw new Error("export button disappeared");
      button.click();
      // Both clicks deliberately happen while the button is still enabled in
      // the DOM — `isProcessing` has not committed. That window is the bug.
      button.click();
    });

    // Wait for the stream to go quiet rather than for a count. Polling for
    // `=== 6` would fail on a *timeout* when the bug over-delivers, which
    // reads like slowness; settling reads like the truth: 10 files arrived.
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
    ).toBe(sizes.length);
    for (const size of sizes) {
      expect(
        names.filter((name) => name === `text-image_${size}x${size}.ico`).length,
        `${size}x${size} delivered exactly once`,
      ).toBe(1);
    }

    expect(realErrors(errors)).toEqual([]);
  });
});
