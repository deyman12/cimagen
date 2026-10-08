import { expect, test } from "@playwright/test";
import {
  appUrl,
  autoDownloadModels,
  realErrors,
  trackErrors,
} from "../helpers/app";
import { uploadImage } from "../helpers/upload";
import { expectDownload } from "../helpers/downloads";
import { FIXTURES } from "../helpers/app";

// A7 regression: model output must never be serialized through
// canvas.toDataURL(). The upscaler library's base64 output path returns a
// W*H*4 typed array from tf.tidy(), and tfjs's scope cleanup calls
// Object.keys() on it — which throws `RangeError: Invalid array length` for
// outputs >= 33.5 MP and allocates O(W*H) transient JS strings below that.
// The fix rasterizes the tensor directly (tf.browser.toPixels), so a correct
// export performs zero toDataURL calls on this page.
test.describe("image upscaler output serialization", () => {
  test("preview and PNG export never route model output through toDataURL", async ({
    page,
  }) => {
    test.setTimeout(240_000);
    const errors = trackErrors(page);

    await page.addInitScript(() => {
      const w = window as unknown as { __toDataURLCalls: string[] };
      w.__toDataURLCalls = [];
      const original = HTMLCanvasElement.prototype.toDataURL;
      HTMLCanvasElement.prototype.toDataURL = function (
        ...args: Parameters<typeof original>
      ) {
        w.__toDataURLCalls.push(`${this.width}x${this.height}`);
        return original.apply(this, args);
      };
    });

    await page.goto(appUrl("/image-upscaler"));
    const consent = autoDownloadModels(page);
    await uploadImage(page, FIXTURES.sampleBefore);

    const exportPng = page.getByRole("button", { name: "PNG", exact: true });
    await expect(exportPng, "preview completes and export enables").toBeEnabled(
      { timeout: 120_000 },
    );

    await expectDownload(page, () => exportPng.click(), { extension: "png" });

    const calls = await page.evaluate(() =>
      (window as unknown as { __toDataURLCalls: string[] }).__toDataURLCalls.slice(),
    );
    expect(
      calls,
      "model output must be rasterized tensor -> canvas, not base64",
    ).toEqual([]);
    expect(
      await consent.drain(),
      "the weights arrived through the dialog, not behind it",
    ).toBeGreaterThan(0);
    expect(realErrors(errors)).toEqual([]);
  });
});
