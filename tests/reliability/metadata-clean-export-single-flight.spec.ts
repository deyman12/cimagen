import { expect, test } from "@playwright/test";
import { appUrl, realErrors, trackErrors, FIXTURES } from "../helpers/app";
import { uploadImage } from "../helpers/upload";

// B13 regression, metadata-viewer instance. `handleDownloadClean` awaits a
// full-resolution pipeline (FileReader -> Image decode -> canvas.toBlob) and the
// button is gated only on `hasImage`, so every click inside that window started
// another encode. Measured before the guard: three clicks dispatched in one task
// on a 111 KB photo produced three identical `clean_<name>` downloads (first at
// 203 ms) — the same stacked-pipeline shape already closed for the upscaler,
// ICO, PDF and html-to-image exports. The handler now flips a ref synchronously,
// so extra clicks are dropped.

test.describe("metadata viewer clean-export concurrency", () => {
  test("a same-task double click delivers one clean image", async ({ page }) => {
    test.setTimeout(180_000);
    const errors = trackErrors(page);

    await page.goto(appUrl("/metadata-viewer"));
    await uploadImage(page, FIXTURES.sampleBefore);
    await expect
      .poll(
        () =>
          page
            .getByRole("button", { name: "Download Without Metadata" })
            .isDisabled(),
        { timeout: 30_000, message: "preview parsed and clean export enabled" },
      )
      .toBe(false);

    const names: string[] = [];
    page.on("download", (download) => names.push(download.suggestedFilename()));

    await page.evaluate(() => {
      const button = [...document.querySelectorAll("button")].find(
        (candidate) =>
          (candidate.textContent || "").trim() === "Download Without Metadata",
      );
      if (!button) throw new Error("clean export button disappeared");
      button.click();
      button.click();
      button.click();
    });

    // Settle the download stream rather than polling for `=== 1`, so
    // over-delivery reads as the count it produced.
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
    expect(names[0]).toBe("clean_before.jpg");

    // A click after the pipeline settles is a real re-export, not a dropped one.
    const again = page.waitForEvent("download", { timeout: 60_000 });
    await page.getByRole("button", { name: "Download Without Metadata" }).click();
    expect((await again).suggestedFilename()).toBe("clean_before.jpg");

    expect(realErrors(errors)).toEqual([]);
  });
});
