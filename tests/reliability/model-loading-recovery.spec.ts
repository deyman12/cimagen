import { expect, test } from "@playwright/test";
import { appUrl, autoDownloadModels, FIXTURES } from "../helpers/app";
import { uploadImage } from "../helpers/upload";

// A5 model-loading reliability: both CDN-backed tools used to cache failed
// model loads permanently. The upscaler replayed a rejected instance promise
// forever (retry was possible only after a page reload); tesseract.js v7
// swallows createWorker rejections, so a language-data fetch failure froze
// the OCR UI at "Loading Language Traineddata" with no error at all. These
// tests inject deterministic network failures (route interception) and prove
// the failure is surfaced AND a later retry succeeds without a reload. The
// success halves intentionally use the real CDN, matching tools/upscaler.spec
// and tools/ocr.spec; OCR also asserts language data is fetched from the
// shipped, content-hashed path under models/tesseract/.
//
// QL-2 changed the *shape* of the upscaler failure, not its honesty: the ESRGAN
// weights are now fetched by the consent gate rather than by tfjs, so the banner
// reads "Could not download <model> (HTTP 500)" instead of tfjs's
// "failed with status code 500". The status code still reaches the user and the
// message now names which file failed. The retry arm is the part that matters
// here: a download that failed earns no session grant, so the second attempt has
// to ask again rather than resume in silence.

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
    const consent = autoDownloadModels(page);
    await uploadImage(page, FIXTURES.sampleBefore);

    // Failure is surfaced (the gate's own wording, status code included).
    const banner = page.getByText(/Could not download .+ \(HTTP 500\)/);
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

    // Two asks, one per attempt: the failed download granted nothing, so the
    // retry could not have gone silent. `toBeGreaterThanOrEqual` rather than an
    // exact count because a shard-by-shard retry sequence is the app's business,
    // not this claim's.
    expect(
      await consent.drain(),
      "the healed network re-asked before it re-fetched",
    ).toBeGreaterThanOrEqual(2);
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
    // Every OCR byte moves inside tesseract's own worker scope, so the dialog is
    // the only gate on this channel — it has to be answered for the run to start.
    const consent = autoDownloadModels(page);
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
        "language data is fetched from the shipped, content-hashed path",
      ).toMatch(/\/models\/tesseract\/lang\.[0-9a-f]{8}\/eng\.traineddata\.gz$/);
    }

    // One ask covered both attempts: the retry after Remove is the same
    // capability the user already agreed to in this session. Consent is
    // per-capability, not per-fetch.
    expect(
      await consent.drain(),
      "the two OCR attempts were authorised by one dialog",
    ).toBe(1);
  });
});
