import { expect, test } from "@playwright/test";
import { appUrl, realErrors, trackErrors } from "../helpers/app";
import { uploadImage } from "../helpers/upload";
import { expectDownload } from "../helpers/downloads";
import { FIXTURES } from "../helpers/app";

// Enhanced upscaling fetches @upscalerjs model weights from jsDelivr at
// runtime — that behavior is intentionally preserved (docs/offline.md);
// the test asserts it happens rather than mocking it away. Export re-runs
// the upscale at full resolution (~18 s observed), so timing is generous
// and completion is detected semantically (enabled export + download).

test.describe("image upscaler", () => {
  test("enhanced model -> processing -> PNG export", async ({ page }) => {
    test.setTimeout(240_000);
    const errors = trackErrors(page);
    const modelRequests: string[] = [];
    page.on("request", (req) => {
      if (/jsdelivr|@upscaler|unpkg|cdn/i.test(req.url())) {
        modelRequests.push(req.url());
      }
    });

    await page.goto(appUrl("/image-upscaler"));
    await uploadImage(page, FIXTURES.sampleBefore);

    // The enhanced tiers live behind custom UI: tier pills are plain
    // buttons, and "Upscale Method" is a CreatorSelect (label + button
    // trigger + [role=listbox] of option buttons — not a native <select>).
    await page.getByRole("button", { name: "Quality", exact: true }).click();
    await expect(
      page.locator("strong", { hasText: "ESRGAN Legacy" }),
      "Quality tier preselects its model",
    ).toBeVisible();

    // Exercise the custom dropdown itself: open it and re-pick the option.
    // PG-36 folded the caption into the trigger's accessible name, so the panel
    // opens by label; the option is still reached inside [role="listbox"]
    // because a closed panel keeps its options mounted and pointer-events-none.
    const methodTrigger = page.getByLabel("Upscale Method", { exact: true });
    await methodTrigger.click();
    const legacyOption = page.locator('[role="listbox"] button', {
      hasText: "ESRGAN Legacy",
    });
    await expect(legacyOption).toBeVisible();
    await legacyOption.click();

    const exportPng = page.getByRole("button", { name: "PNG", exact: true });
    await expect(exportPng, "processing completes and export enables")
      .toBeEnabled({ timeout: 120_000 });
    await expect
      .poll(() => exportPng.isEnabled(), { timeout: 60_000 })
      .toBe(true);

    await expectDownload(page, () => exportPng.click(), { extension: "png" });

    expect(
      modelRequests.length,
      "enhanced path acquired its model over the network (jsDelivr/CDN)",
    ).toBeGreaterThan(0);
    expect(realErrors(errors)).toEqual([]);
  });
});
