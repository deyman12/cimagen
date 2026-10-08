import { expect, test, type Page } from "@playwright/test";
import {
  appUrl,
  autoDownloadModels,
  FIXTURES,
  realErrors,
  trackErrors,
} from "../helpers/app";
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
// Recorder: IN-05 moved this surface onto the app's shared `JobProgress`, and
// `JobProgress` is what owns `aria-busy="true"` in this app — the upscaler's
// preview overlay now carries one too, so "the first busy element" is no longer
// a synonym for "the export card". The recorder therefore takes the busy
// element by count and records that count: exactly one may exist at a time, and
// if a second ever appears the trace stops sampling rather than silently
// reading whichever one comes first. It renders the
// `aria-label="Upscale inference progress"` bar only while a percentage exists,
// so "no bar" is itself the observable indeterminate state.

type Sample = {
  message: string;
  percent: number | null;
  /** How many `[aria-busy="true"]` surfaces existed at this frame. */
  busy: number;
};

const TRACE_SCRIPT = `
  (() => {
    const trace = (window.__exportProgress = []);
    let last = null;
    const tick = () => {
      const boxes = document.querySelectorAll("[aria-busy='true']");
      const box = boxes.length === 1 ? boxes[0] : null;
      let entry = null;
      if (box) {
        const bar = box.querySelector(
          "[role='progressbar'][aria-label='Upscale inference progress']",
        );
        const raw = bar && bar.getAttribute("aria-valuenow");
        const ps = box.querySelectorAll("p");
        entry = {
          message: (ps[0]?.textContent || "").trim(),
          percent: raw === null || raw === undefined || !bar ? null : Number(raw),
          busy: boxes.length,
        };
      }
      const key = entry ? entry.message + "|" + entry.percent + "|" + entry.busy : "";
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
    test.setTimeout(720_000);
    const errors = trackErrors(page);
    await page.addInitScript(TRACE_SCRIPT);
    await page.addInitScript(ANNOUNCE_SCRIPT);

    await page.goto(appUrl("/image-upscaler"));
    const consent = autoDownloadModels(page);
    await uploadImage(page, FIXTURES.textImage);

    const png = page.getByRole("button", { name: "PNG", exact: true });
    await expect(png, "export controls are reachable").toBeEnabled({
      timeout: 180_000,
    });

    // The preview job runs on upload, and its surface has to finish first. This
    // is the completion anchor the enabled-button wait never was: the Export
    // buttons enable on `hasImage` alone (the lesson recorded in
    // `background-remover.spec.ts`), so clicking at that instant starts a second
    // job concurrently — measured, with two `[aria-busy]` surfaces in the tree at
    // once. The export card is only "the one progress surface" when the preview
    // is not also running.
    const surface = page.locator("[aria-busy='true']");
    await expect(
      surface,
      "the preview job mounts its own surface",
    ).toHaveCount(1, { timeout: 30_000 });
    await expect(
      surface,
      "the preview job ends before the export starts",
    ).toHaveCount(0, { timeout: 420_000 });

    // At rest the surface does not exist — it is not a permanent decoration.
    await expect(
      page.locator("[aria-busy='true']"),
      "no progress surface before an export",
    ).toHaveCount(0);
    await expect(
      page.getByRole("progressbar", { name: "Upscale inference progress" }),
      "no bar before an export",
    ).toHaveCount(0);

    const downloadPromise = page.waitForEvent("download", { timeout: 480_000 });
    await png.click();

    // The surface is up immediately, and the other formats stay locked (the A8
    // single-flight guard must survive this wiring). "One" is part of the claim:
    // the preview overlay's busy surface must not still be mounted here.
    await expect(
      surface,
      "exactly one progress surface, as soon as the export starts",
    ).toHaveCount(1, { timeout: 5_000 });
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

    // 1b. And every one of those states came from the export card alone: a
    // frame with two busy surfaces would have made the old first-match
    // selector ambiguous, so the trace refuses to sample one.
    for (const entry of samples) {
      expect(entry.busy, `"${entry.message}" is the only busy surface`).toBe(1);
    }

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

    // 6. Screen-reader traffic is per stage transition, not per tick: the app
    // keeps one live region (D1) and the ~50 percentage updates must not become
    // ~50 announcements.
    //
    // The bound is derived from the run rather than typed in. This session now
    // contains two passes of the same pipeline — the preview job the test waits
    // for, then the export — so an absolute ceiling would have to guess how many
    // passes happen. Instead: every pass ends in "Post-processing output", that
    // count is the number of passes, and no stage may be announced more than once
    // per pass. Measured here: 13 announcements over 2 passes (a stage sequence of
    // 6 per pass plus the preview's "Processing..."), against dozens of percentage
    // frames that produced no announcement text at all.
    const announcements = await page.evaluate(
      () => (window as unknown as { __announcements: string[] }).__announcements,
    );
    const stageNews = announcements.filter(
      (text) => !/^(Exporting\.\.\.|Download started:)/.test(text),
    );
    for (const text of stageNews) {
      expect(
        text,
        `announcement "${text}" is not a percentage tick`,
      ).not.toMatch(/\d+(?:\.\d+)?%/);
    }
    const passes = stageNews.filter(
      (text) => text === "Post-processing output",
    ).length;
    expect(passes, `the session completed ${passes} pipeline pass(es)`).toBeGreaterThan(0);
    const announcementCounts = new Map<string, number>();
    for (const text of stageNews) {
      announcementCounts.set(text, (announcementCounts.get(text) ?? 0) + 1);
    }
    for (const [text, count] of announcementCounts) {
      expect(
        count,
        `stage "${text}" announced ${count}x across ${passes} pass(es) (${JSON.stringify(
          stageNews,
        )})`,
      ).toBeLessThanOrEqual(passes);
    }
    console.log(
      `announcements: ${stageNews.length} over ${passes} passes, ${measured.length} percentage frames`,
    );
    expect(
      stageNews.some((text) => /Upscaling/.test(text)),
      "the inference pass is announced",
    ).toBe(true);

    // Both passes in this session — the preview and the export — ran behind the
    // consent dialog, and the export's own `Downloading … assets if needed` line
    // stays true because the weights were already fetched with explicit consent.
    expect(
      await consent.drain(),
      "the first byte of the model was asked for, not taken",
    ).toBeGreaterThan(0);

    expect(realErrors(errors)).toEqual([]);
  });
});
