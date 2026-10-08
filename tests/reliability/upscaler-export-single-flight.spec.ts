import { expect, test } from "@playwright/test";
import { appUrl, autoDownloadModels, realErrors, trackErrors } from "../helpers/app";
import { uploadImage } from "../helpers/upload";
import { FIXTURES } from "../helpers/app";

// A8 regression: each upscaler export re-runs the full-resolution pipeline as
// a fresh GPU job (~200 s measured for a 12 MP input on desktop-class hardware).
// The old per-format guard left the other format buttons clickable for the
// whole duration, so a second click started a parallel pipeline — measured to
// contend on the single TFJS backend until both finished together, pure
// duplicated work. Exports must be single-flight: while one export runs, all
// export buttons are disabled; they unlock when it completes.
test.describe("image upscaler export concurrency", () => {
  test("all export buttons are disabled while an export is running", async ({
    page,
  }) => {
    test.setTimeout(240_000);
    const errors = trackErrors(page);

    await page.goto(appUrl("/image-upscaler"));
    const consent = autoDownloadModels(page);
    await uploadImage(page, FIXTURES.sampleBefore);

    const png = page.getByRole("button", { name: "PNG", exact: true });
    const jpg = page.getByRole("button", { name: "JPG", exact: true });
    const webp = page.getByRole("button", { name: "WEBP", exact: true });
    await expect(png, "preview completes and export enables").toBeEnabled({
      timeout: 120_000,
    });

    const downloadPromise = page.waitForEvent("download", { timeout: 180_000 });
    await png.click();
    await expect(jpg, "other formats lock while exporting").toBeDisabled({
      timeout: 2_000,
    });
    await expect(webp).toBeDisabled();
    await expect(png).toBeDisabled();

    const download = await downloadPromise;
    await download.cancel();
    await expect(jpg, "exports unlock after completion").toBeEnabled({
      timeout: 10_000,
    });
    expect(
      await consent.drain(),
      "the preview and the export ran on one consented model load",
    ).toBeGreaterThan(0);
    expect(realErrors(errors)).toEqual([]);
  });
});
