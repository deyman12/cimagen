import { expect, test } from "@playwright/test";
import { appUrl, realErrors, trackErrors, FIXTURES } from "../helpers/app";
import { uploadImage } from "../helpers/upload";

// C1 regression, ICO slice. The export used to fire one anchor-click per size
// while its guard was `isProcessing` state — which cannot reject a second click
// that lands before React commits, because that click's handler still reads the
// pre-export render closure. Measured at a3be5b1 (three identical runs): the
// 6-size set exported as two interleaved loops, 10 downloads arrived and
// `text-image_256x256.ico` was one of the files never delivered.
//
// PG-33 (`reports/114`) folded the loop into one multi-entry container, so the
// *partial set* failure mode is gone by construction: there is no set to be
// partial about. The duplicate-click window is not gone, and it is still a
// same-task race, so the guard stays and this arm stays — but the contract it
// proves changed shape with the artifact. Re-measured, not assumed: planting
// `if (false && !flight.tryBegin())` in `useIcoConverter.ts:88` and rebuilding
// makes this arm fail with `settled after 2 download(s): text-image.ico,
// text-image.ico` — the same file handed over twice, which the browser saves
// under a renamed copy the user never asked for. Counting files is therefore
// still the surface that shows the bug.
//
// The double click is dispatched inside one `page.evaluate`, with no
// actionability wait between the two `click()` calls — waiting would let React
// disable the button and would then measure "the user clicked twice on purpose",
// which is legitimate and re-exports.
test.describe("ico converter export concurrency", () => {
  test("a same-task double click exports the container exactly once", async ({
    page,
  }) => {
    test.setTimeout(180_000);
    const errors = trackErrors(page);

    await page.goto(appUrl("/ico-converter"));
    await uploadImage(page, FIXTURES.textImage);
    const exportButton = page.getByRole("button", { name: /Download ICO/ });
    await expect(exportButton, "crop completes and export enables").toBeEnabled({
      timeout: 60_000,
    });

    const names: string[] = [];
    page.on("download", (download) => names.push(download.suggestedFilename()));

    await page.evaluate(() => {
      const find = () =>
        [...document.querySelectorAll("button")].find((button) =>
          /Download ICO/.test(button.textContent || ""),
        );
      const button = find();
      if (!button) throw new Error("export button disappeared");
      button.click();
      // Both clicks deliberately happen while the button is still enabled in
      // the DOM — `isProcessing` has not committed. That window is the bug.
      button.click();
    });

    // Wait for the stream to go quiet rather than for a count. Polling for
    // `=== 1` would fail on a *timeout* when the bug over-delivers, which reads
    // like slowness; settling reads like the truth: two files arrived.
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
    expect(names[0], "the container is named after the source").toBe(
      "text-image.ico",
    );

    expect(realErrors(errors)).toEqual([]);
  });
});
