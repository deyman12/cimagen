import { expect, test, type Page } from "@playwright/test";
import { appUrl, FIXTURES, realErrors, trackErrors } from "../helpers/app";
import { uploadImage } from "../helpers/upload";

// A8-C5 — the upscaler's export path shows the progress the pipeline already
// measures. Before this, `useUpscalerExport` called `upscaleImage` with no
// `onStatus`, so a re-run that A8 measured at minutes of GPU time displayed
// nothing but a spinner (`overlayCount: 0`), while the identical stream was
// already driving the preview overlay.
//
// The claims are about honesty, not presence, so they are made against a trace
// of the DOM sampled on animation frames — a single snapshot cannot tell a real
// percentage from a stub, and cannot catch a number that is *inherited* after
// the measurement stops (the measured shape: inference reported 100%, then
// post-processing ran 89 s with nothing to report).
//
// Recorder: the surface is the only `[aria-busy="true"]` element in the app and
// it renders the `aria-label="Upscale inference progress"` bar only while a
// percentage exists, so "no bar" is itself the observable indeterminate state.

type Sample = {
  message: string;
  percent: number | null;
};

const TRACE_SCRIPT = `
  (() => {
    const trace = (window.__exportProgress = []);
    let last = null;
    const tick = () => {
      const box = document.querySelector("[aria-busy='true']");
      let entry = null;
      if (box) {
        const bar = box.querySelector(
          "[role='progressbar'][aria-label='Upscale inference progress']",
        );
        const raw = bar && bar.getAttribute("aria-valuenow");
        const ps = box.querySelectorAll("p");
        entry = {
          message: (ps[0]?.textContent || "").trim(),
          percent: raw === null ? null : Number(raw),
        };
      }
      const key = entry ? entry.message + "|" + entry.percent : "";
      if (key !== last) {
        last = key;
        trace.push(entry);
      }
      requestAnimationFrame(tick);
    };
    tick();
  })();
`;

function traceOf(page: Page): Promise<Array<Sample | null>> {
  return page.evaluate(
    () =>
      (window as unknown as { __exportProgress: Array<Sample | null> })
        .__exportProgress,
  );
}

/**
 * The app's single live region (D1), recorded the way `a11y-floor.spec.ts`
 * records it — the stage announcements are transient, so polling can miss them.
 */
const ANNOUNCE_SCRIPT = `
  (() => {
    const texts = (window.__announcements = []);
    let last = null;
    const attach = () => {
      const region = document.querySelector('[role="status"]');
      if (!region) { requestAnimationFrame(attach); return; }
      new MutationObserver(() => {
        const text = region.textContent || "";
        if (text !== last) { last = text; texts.push(text); }
      }).observe(region, { childList: true, characterData: true, subtree: true });
    };
    attach();
  })();
`;

/** Every stage line the pipeline can emit; nothing else may reach the surface. */
const STAGE_GRAMMAR =
  /^(Exporting at full resolution|Loading model|Using .+|Loading .+ runtime|Loading .+ [24]x model|Downloading .+ assets if needed|Warming \d+px patches|Upscaling [24]x with \d+px patches|Upscaling \d+%|Post-processing output)$/;

test.describe("A8-C5 upscaler export progress", () => {
  test("the export surface reports measured stages, a real percentage, and no invented number", async ({
    page,
  }) => {
    test.setTimeout(420_000);
    const errors = trackErrors(page);
    await page.addInitScript(TRACE_SCRIPT);
    await page.addInitScript(ANNOUNCE_SCRIPT);

    await page.goto(appUrl("/image-upscaler"));
    await uploadImage(page, FIXTURES.textImage);

    const png = page.getByRole("button", { name: "PNG", exact: true });
    await expect(png, "preview completes and export enables").toBeEnabled({
      timeout: 180_000,
    });

    // At rest the surface does not exist — it is not a permanent decoration.
    await expect(
      page.locator("[aria-busy='true']"),
      "no progress surface before an export",
    ).toHaveCount(0);
    await expect(
      page.getByRole("progressbar", { name: "Upscale inference progress" }),
      "no bar before an export",
    ).toHaveCount(0);

    const downloadPromise = page.waitForEvent("download", { timeout: 360_000 });
    await png.click();

    // The surface is up immediately, and the other formats stay locked (the A8
    // single-flight guard must survive this wiring).
    const surface = page.locator("[aria-busy='true']");
    await expect(surface, "export progress appears as soon as the export starts").toBeAttached({
      timeout: 5_000,
    });
    await expect(page.getByRole("button", { name: "JPG", exact: true })).toBeDisabled();
    await expect(page.getByRole("button", { name: "WEBP", exact: true })).toBeDisabled();

    const download = await downloadPromise;
    await download.cancel();

    await expect(
      surface,
      "the surface is gone once the export completes",
    ).toHaveCount(0, { timeout: 10_000 });
    await expect(png, "exports unlock after completion").toBeEnabled();

    const trace = await traceOf(page);
    const samples = trace.filter((s): s is Sample => s !== null);

    // 1. It progressed — one snapshot cannot tell real work from a static label.
    expect(samples.length, "the surface went through several states").toBeGreaterThan(3);

    // 2. Indeterminate FIRST: loading/warmup are not measurable, so no bar exists.
    const opening = samples[0];
    expect(opening, "the surface was sampled while running").toBeDefined();
    expect(opening?.percent, "the opening stage reports no percentage").toBeNull();

    // 3. The percentage is real: bounded, non-decreasing, and multi-valued.
    const measured = samples
      .filter((s) => s.percent !== null)
      .map((s) => s.percent as number);
    expect(measured.length, "inference produced measured samples").toBeGreaterThan(0);
    for (const value of measured) {
      expect(value, `percent ${value} in range`).toBeGreaterThanOrEqual(1);
      expect(value, `percent ${value} in range`).toBeLessThanOrEqual(100);
    }
    for (let i = 1; i < measured.length; i += 1) {
      const previous = measured[i - 1];
      const current = measured[i];
      expect(
        current,
        `measured progress never runs backwards (${previous} -> ${current})`,
      ).toBeGreaterThanOrEqual(previous ?? 0);
    }
    expect(
      new Set(measured).size,
      "the bar tracks a pass, not a single jump",
    ).toBeGreaterThan(2);

    // 4. THE anti-fabrication claim: after inference reports its last number,
    // the unmeasured tail must NOT inherit it. Measured shape — post-processing
    // runs tens of seconds after "Upscaling 100%".
    const lastMeasuredIndex =
      samples.length -
      [...samples].reverse().findIndex((s) => s.percent !== null) -
      1;
    expect(
      samples.length - lastMeasuredIndex - 1,
      "a stage after the final percentage"
    ).toBeGreaterThan(0);
    const tail = samples.slice(lastMeasuredIndex + 1);
    for (const entry of tail) {
      expect(
        entry.percent,
        `"${entry.message}" carries no inherited number`,
      ).toBeNull();
    }

    // 5. Every line is one the pipeline itself emitted — no synthesized copy.
    for (const entry of samples) {
      expect(entry.message, "stage line is a real pipeline stage").toMatch(
        STAGE_GRAMMAR,
      );
    }
    expect(
      samples.some((s) => s.message === "Post-processing output"),
      "the tail is the pipeline's own post-processing stage",
    ).toBe(true);

    // 6. Screen-reader traffic is per stage, not per tick: the app keeps one
    // live region (D1) and the ~50 percentage updates must not become ~50
    // announcements.
    const announcements = await page.evaluate(
      () => (window as unknown as { __announcements: string[] }).__announcements,
    );
    const stageNews = announcements.filter(
      (text) => !/^(Exporting\.\.\.|Download started:)/.test(text),
    );
    expect(
      stageNews.length,
      `stage announcements stay per-stage (${JSON.stringify(stageNews)})`,
    ).toBeLessThanOrEqual(8);
    expect(
      stageNews.some((text) => /Upscaling/.test(text)),
      "the inference pass is announced",
    ).toBe(true);

    expect(realErrors(errors)).toEqual([]);
  });
});
