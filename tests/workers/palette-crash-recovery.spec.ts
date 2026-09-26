import { expect, test } from "@playwright/test";
import { appUrl, realErrors, trackErrors, FIXTURES } from "../helpers/app";
import { uploadImage } from "../helpers/upload";

// SEC-010: the palette worker's onerror used to leave the UI stuck in
// "processing" forever. The fix rejects the in-flight request and drops the
// worker so the next request rebuilds it. This test simulates a real worker
// crash (window.Worker is wrapped BEFORE any script runs, because the worker
// is constructed at mount) and then proves RECOVERY — a re-extraction after
// the crash must render swatches again, not merely show an error.

test.describe("worker crash recovery (palette, SEC-010)", () => {
  test("crashed worker surfaces an error and a later request rebuilds it", async ({
    page,
  }) => {
    test.setTimeout(180_000);
    const errors = trackErrors(page);

    await page.addInitScript(() => {
      const w = window as unknown as { __armCrash?: boolean };
      w.__armCrash = true;
      const OriginalWorker = window.Worker;
      function CrashingWorker(
        url: string | URL,
        options?: WorkerOptions,
      ): Worker {
        const worker = new OriginalWorker(url, options);
        const origPost = worker.postMessage.bind(worker);
        let fired = false;
        worker.postMessage = ((
          message: unknown,
          transfer?: Transferable[],
        ) => {
          if (transfer) origPost(message, transfer);
          else origPost(message);
          if (w.__armCrash && !fired) {
            fired = true;
            window.setTimeout(() => {
              if (w.__armCrash && typeof worker.onerror === "function") {
                worker.onerror(
                  new ErrorEvent("error", {
                    message: "simulated worker crash",
                  }),
                );
              }
            }, 300);
          }
        }) as Worker["postMessage"];
        return worker;
      }
      window.Worker =
        CrashingWorker as unknown as typeof Worker;
    });

    await page.goto(appUrl("/color-palette-extractor"));
    await uploadImage(page, FIXTURES.sampleOcr);

    // Crash is surfaced, result cleared — the pre-fix symptom was a
    // permanently stuck "processing" state with neither.
    await expect(
      page.getByText("simulated worker crash"),
      "worker crash reaches the UI",
    ).toBeVisible({ timeout: 30_000 });

    // Disarm and nudge the "Dominant Colors" range (not label-associated, so
    // resolved by DOM order) — a settings change re-triggers extraction.
    await page.evaluate(() => {
      (window as unknown as { __armCrash?: boolean }).__armCrash = false;
    });
    const slider = page
      .locator("label", { hasText: "Dominant Colors" })
      .first()
      .locator("xpath=following::input[@type='range'][1]");
    await slider.click();
    await page.keyboard.press("ArrowRight");

    await expect(
      page.getByText(/#[0-9a-f]{6}/i).first(),
      "extraction recovers with a rebuilt worker",
    ).toBeVisible({ timeout: 60_000 });
    await expect(page.getByText("simulated worker crash")).toBeHidden();

    expect(realErrors(errors)).toEqual([]);
  });
});
