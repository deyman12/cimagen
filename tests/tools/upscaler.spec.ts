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
    // The panel may only be opened once the consented transfer is *observably*
    // over. The export button is not that signal — the card renders it as
    // `disabled={!hasImage || isAnyExporting}`, so it enables the moment an image
    // is uploaded, while DEC-Q4-1's dialog is still up. Opening the panel inside
    // that window lets `autoDownloadModels` press its Download button, which is
    // an outside mousedown and closes the panel (CreatorSelect); Playwright then
    // keeps clicking the option's `opacity-0` layout box against the
    // model-detail card until the 240 s timeout. The finished preview pass is the
    // real end of the transfer — the weights are in the vault by then, so no
    // further ask is possible and the watcher has nothing left to click.
    const exportPng = page.getByRole("button", { name: "PNG", exact: true });
    await expect(exportPng, "the consented preview run completes and export enables")
      .toBeEnabled({ timeout: 180_000 });

    const previewTime = page
      .locator("p", { hasText: /^Preview time$/ })
      .locator("xpath=following-sibling::p[1]");
    await expect
      .poll(() => previewTime.innerText(), {
        message: "the consented preview pass ran to completion",
        timeout: 180_000,
      })
      .not.toBe("-");

    // The invariant the dropdown interaction rests on, asserted rather than
    // assumed: nothing is pending that could press a button outside the panel.
    await expect(
      page.getByRole("dialog", { name: /model files/i }),
      "no consent dialog is pending when the method dropdown opens",
    ).toBeHidden();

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
