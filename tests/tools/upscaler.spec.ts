import { expect, test } from "@playwright/test";
import { appUrl, autoDownloadModels, realErrors, trackErrors } from "../helpers/app";
import { uploadImage } from "../helpers/upload";
import { expectDownload } from "../helpers/downloads";
import { FIXTURES } from "../helpers/app";

// Enhanced upscaling fetches @upscalerjs model weights at runtime, but not
// silently: DEC-Q4-1 puts a consent dialog in front of the first byte, and
// `autoDownloadModels` is what a user's "Download" click looks like. The test
// still asserts the request happens rather than mocking it away. Export re-runs
// the upscale at full resolution (~18 s observed), so timing is generous and
// completion is detected semantically (enabled export + download).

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
    const consent = autoDownloadModels(page);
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
    // opens by label; the option is still reached inside [role="listbox"].
    //
    // It is opened only after the consented run finishes, because the tier click
    // above is what starts that job: DEC-Q4-1's dialog can open at any moment in
    // the next seconds, and `autoDownloadModels` answers it by pressing a button
    // outside this select — an outside mousedown, which closes an open dropdown.
    // Measured as a 240 s timeout on the option click, with the panel inert and
    // the model-detail card intercepting the pointer. Waiting for the preview is
    // also the observable end of the transfer, so nothing here races the modal.
    const exportPng = page.getByRole("button", { name: "PNG", exact: true });
    await expect(exportPng, "the consented preview run completes and export enables")
      .toBeEnabled({ timeout: 180_000 });

    const methodTrigger = page.getByLabel("Upscale Method", { exact: true });
    await expect(methodTrigger).toHaveAttribute("aria-expanded", "false");
    await methodTrigger.click();
    await expect(
      methodTrigger,
      "the label names the trigger that opens the panel",
    ).toHaveAttribute("aria-expanded", "true");
    const legacyOption = page.locator('[role="listbox"] button', {
      hasText: "ESRGAN Legacy",
    });
    // aria-expanded is the assertion that the panel is really open. The closed
    // panel keeps its options mounted at `opacity-0 pointer-events-none`, and
    // Playwright calls that visible, so toBeVisible alone cannot tell an open
    // panel from a panel the modal just closed under the click.
    await legacyOption.click();
    await expect(
      methodTrigger,
      "the option click was received, which closes the panel",
    ).toHaveAttribute("aria-expanded", "false");

    await expectDownload(page, () => exportPng.click(), { extension: "png" });

    expect(
      await consent.drain(),
      "the enhanced tier asked for consent before it downloaded",
    ).toBeGreaterThan(0);
    expect(
      modelRequests.length,
      "enhanced path acquired its model over the network (jsDelivr/CDN)",
    ).toBeGreaterThan(0);
    expect(realErrors(errors)).toEqual([]);
  });
});
