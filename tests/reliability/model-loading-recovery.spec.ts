import { expect, test } from "@playwright/test";
import { appUrl, FIXTURES } from "../helpers/app";
import { uploadImage } from "../helpers/upload";

// A5 model-loading reliability: both CDN-backed tools used to cache failed
// model loads permanently. The upscaler replayed a rejected instance promise
// forever (retry was possible only after a page reload); tesseract.js v7
// swallows createWorker rejections, so a language-data fetch failure froze
// the OCR UI at "Loading Language Traineddata" with no error at all. These
// tests inject deterministic network failures (route interception) and prove
// the failure is surfaced AND a later retry succeeds without a reload. The
// success halves intentionally use the real CDN, matching tools/upscaler.spec
// and tools/ocr.spec; OCR also asserts language data is now fetched from a
// version-pinned (@1.0.0) immutable path.

const upscalerAssets = (href: string) =>
  href.includes("cdn.jsdelivr.net/npm/@upscalerjs");

test.describe("model loading recovery (A5)", () => {
  test("upscaler: HTTP 500 model load surfaces an error, retry after recovery succeeds", async ({
    page,
  }) => {
    test.setTimeout(300_000);
    let fail = true;
    await page.route((url) => upscalerAssets(url.href), (route) =>
      fail
        ? route.fulfill({
            status: 500,
            contentType: "text/plain",
            body: "simulated cdn error",
          })
        : route.continue(),
    );

    await page.goto(appUrl("/image-upscaler"));
    await uploadImage(page, FIXTURES.sampleBefore);

    // Failure is surfaced (raw CDN status message reaches the banner).
    const banner = page.getByText(/failed with status code 500/);
    await expect(banner, "500 load error is visible").toBeVisible({
      timeout: 90_000,
    });

    // Network heals; a settings change re-triggers the preview effect.
    fail = false;
    await page.getByText("Adaptive Sharpen", { exact: true }).click();

    // Pre-fix, this retry replayed the poisoned rejection forever and the
    // preview time stayed "-". Post-fix it must complete within normal
    // cold-load bounds (~11 s measured; 150 s is generous headroom).
    const previewTime = page
      .locator("p", { hasText: /^Preview time$/ })
      .locator("xpath=following-sibling::p[1]");
    await expect
      .poll(() => previewTime.innerText(), {
        message: "retry rebuilds the model instance and completes",
        timeout: 150_000,
      })
      .not.toBe("-");
    await expect(banner, "error banner cleared by the successful run").toBeHidden();
  });

  test("ocr: traineddata fetch hang surfaces a watchdog error; pinned retry succeeds", async ({
    page,
  }) => {
    test.setTimeout(300_000);
    let fail = true;
    const traineddataRequests: string[] = [];
    page.on("request", (req) => {
      if (req.url().includes("traineddata")) {
        traineddataRequests.push(req.url());
      }
    });
    await page.route((url) => url.href.includes("traineddata"), (route) =>
      fail ? route.abort() : route.continue(),
    );

    await page.goto(appUrl("/ocr-reader"));
    await uploadImage(page, FIXTURES.textImage);

    // Pre-fix: createWorker's swallowed rejection left the UI pending
    // forever. Post-fix: the load watchdog reports the real failure class.
    const banner = page.getByText(/Failed to load the OCR language data/);
    await expect(banner, "watchdog surfaces the hung load").toBeVisible({
      timeout: 150_000,
    });

    // Network heals; Remove + re-upload re-runs recognition from scratch.
    fail = false;
    await page.getByRole("button", { name: "Remove" }).click();
    await uploadImage(page, FIXTURES.textImage);
    const editor = page.locator("textarea").first();
    await expect
      .poll(() => editor.inputValue(), {
        message: "retry recognizes the fixture text",
        timeout: 120_000,
      })
      .toMatch(/HELLO/);
    await expect(banner, "error banner cleared by the successful run").toBeHidden();

    expect(traineddataRequests.length).toBeGreaterThan(0);
    for (const url of traineddataRequests) {
      expect(
        url,
        "language data is fetched from a version-pinned path",
      ).toMatch(/@tesseract\.js-data\/eng@1\.0\.0\/4\.0\.0_best_int\/eng\.traineddata\.gz$/);
    }
  });
});
