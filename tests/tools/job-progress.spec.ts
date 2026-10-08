import { expect, test, type Page } from "@playwright/test";
import {
  appUrl,
  autoDownloadModels,
  FIXTURES,
  realErrors,
  trackErrors,
} from "../helpers/app";
import { uploadImage } from "../helpers/upload";

// IN-05 — the app's one progress surface, driven on the two jobs the `reports/79`
// census left open.
//
// The census found exactly one `role="progressbar"` in 29 tools and two features
// with a measured quantity channel (upscaler, OCR). Everything else that runs
// long enough to be waited on has **no** number to show, and that is the second
// half of the contract: a labelled, busy surface that refuses to grow a bar.
//
//   * OCR has a real percentage. It must render it, and the bar must not exist
//     before the first measured tick.
//   * Background removal reports no quantity at all. Its surface must be
//     labelled and span the whole visible job, and must never present a number
//     it does not have.
//
// Both arms use a DOM-mutation recorder rather than a snapshot or a frame loop.
// A frame sampler was tried first and missed the window outright: the failure
// snapshot showed "Removing background" mounted while the rAF trace contained no
// busy frame at all. A mutation callback fires on the commit itself, so every
// state change is timestamped and the mount cannot slip between frames.
//
//   * OCR has a real percentage. It must render it, and the bar must not exist
//     before the first measured tick.
//   * Background removal reports no quantity at all. Its surface must be
//     labelled and span the whole visible job, and must never present a number
//     it does not have.
//
// The recorder is shared, so the OCR arm is also the inert control for the
// background-removal arm — if the selectors could not see a bar at all, the OCR
// claims would fail rather than pass vacuously.

type Frame = {
  /** absolute page `performance.now()` at this sample, so it can be compared
   * with a timestamp taken from the test. */
  t: number;
  /** how many `[aria-busy="true"]` surfaces existed on this frame */
  busy: number;
  /** stage line of the first busy surface, or "" when nothing is running */
  stage: string;
  /** measured percentage, or null while the stage has no number */
  percent: number | null;
  /** accessible name of the bar, or null when no bar is rendered */
  barLabel: string | null;
  /** any `[role="progressbar"]` in the document, however the app is wired */
  barAnywhere: number;
};

const TRACE_SCRIPT = `
  (() => {
    const trace = (window.__jpTrace = []);
    // The app's own "a job started" clock: when the page itself learns a file
    // arrived. A test-side timestamp cannot be used for this — measured, it put
    // the mount at +252ms and the coverage share at 58%, but that gap was mostly
    // the Playwright file-input round trip, not the app.
    window.__jpJobStart = null;
    document.addEventListener(
      "change",
      (event) => {
        const target = event.target;
        if (
          target instanceof HTMLInputElement &&
          target.type === "file" &&
          window.__jpJobStart === null
        ) {
          window.__jpJobStart = performance.now();
        }
      },
      true,
    );
    let last = null;
    const sample = () => {
      const boxes = document.querySelectorAll("[aria-busy='true']");
      const bars = document.querySelectorAll("[role='progressbar']");
      const bar = bars[0];
      const raw = bar ? bar.getAttribute("aria-valuenow") : null;
      const first = boxes[0];
      const frame = {
        t: Math.round(performance.now()),
        busy: boxes.length,
        stage: first
          ? (first.querySelectorAll("p")[0] || {}).textContent?.trim() || ""
          : "",
        percent: raw === null || raw === undefined ? null : Number(raw),
        barLabel: bar ? bar.getAttribute("aria-label") : null,
        barAnywhere: bars.length,
      };
      const key = [
        frame.busy,
        frame.stage,
        frame.percent,
        frame.barLabel,
        frame.barAnywhere,
      ].join("|");
      if (key !== last) {
        last = key;
        trace.push(frame);
      }
    };
    const boot = () => {
      new MutationObserver(sample).observe(document.documentElement, {
        childList: true,
        subtree: true,
        characterData: true,
        attributes: true,
        attributeFilter: ["aria-busy", "role", "aria-valuenow", "aria-label"],
      });
      sample();
    };
    if (document.documentElement) boot();
    else document.addEventListener("DOMContentLoaded", boot, { once: true });
  })();
`;

/** The app's single live region (D1), observed rather than polled. */
const ANNOUNCE_SCRIPT = `
  (() => {
    const texts = (window.__jpAnnouncements = []);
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

function traceOf(page: Page): Promise<Frame[]> {
  return page.evaluate(
    () => (window as unknown as { __jpTrace: Frame[] }).__jpTrace,
  );
}

function announcementsOf(page: Page): Promise<string[]> {
  return page.evaluate(
    () =>
      (window as unknown as { __jpAnnouncements: string[] })
        .__jpAnnouncements,
  );
}

/** The page's own timestamp for the file `change` that started the job. */
function jobStartOf(page: Page): Promise<number> {
  return page.evaluate(() => {
    const value = (window as unknown as { __jpJobStart: number | null })
      .__jpJobStart;
    if (typeof value !== "number") {
      throw new Error("the tracer recorded no file-change anchor");
    }
    return value;
  });
}

/** Every frame between the first and last running frame, gaps included. */
function runningRun(trace: Frame[]): Frame[] {
  const first = trace.findIndex((frame) => frame.busy > 0);
  if (first === -1) return [];
  let last = first;
  for (let i = trace.length - 1; i > first; i -= 1) {
    const frame = trace[i];
    if (frame && frame.busy > 0) {
      last = i;
      break;
    }
  }
  return trace.slice(first, last + 1);
}

test.describe("IN-05 job progress contract", () => {
  test("OCR renders its measured percentage, and nothing before the first tick", async ({
    page,
  }) => {
    test.setTimeout(240_000);
    const errors = trackErrors(page);
    await page.addInitScript(TRACE_SCRIPT);
    await page.addInitScript(ANNOUNCE_SCRIPT);

    await page.goto(appUrl("/ocr-reader"));
    const consent = autoDownloadModels(page);
    await uploadImage(page, FIXTURES.textImage);

    // PG-36 attached the pane's "OCR Result" caption to the textarea.
    const editor = page.getByLabel("OCR Result");
    await expect(editor, "the editor pane mounts").toBeVisible({
      timeout: 30_000,
    });
    // The completion signal is the recognised text itself: the textarea is
    // mounted while recognition is still running, and the bar is legitimately
    // absent at the start, so "no bar" would end this test before the job did.
    await expect
      .poll(() => editor.inputValue(), {
        message: "OCR recognises the fixture words",
        timeout: 120_000,
      })
      .toMatch(/HELLO/);

    const bar = page.getByRole("progressbar", {
      name: "OCR recognition progress",
    });
    await expect(
      bar,
      "the bar is gone once the job is over",
    ).toHaveCount(0, { timeout: 10_000 });
    await expect(
      page.locator("[aria-busy='true']"),
      "and so is the surface",
    ).toHaveCount(0, { timeout: 10_000 });

    const trace = await traceOf(page);
    const run = runningRun(trace);

    expect(
      run.length,
      `the run was sampled across several states (${JSON.stringify(
        run.map((frame) => [frame.stage, frame.percent]),
      )})`,
    ).toBeGreaterThan(2);

    // 1. One surface, not one per region.
    for (const frame of run) {
      expect(frame.busy, `frame at ${frame.t}ms`).toBe(1);
    }

    // 2. THE anti-fabrication opening: the hook seeds 0 before the library
    // reports anything, and 0 is not a measurement — so the first running
    // frame must carry the stage line with no bar.
    const opening = run[0];
    expect(opening?.stage, "the surface names the stage").not.toBe("");
    expect(opening?.percent, "the opening stage reports no number").toBeNull();
    expect(opening?.barAnywhere, "and there is no bar to read").toBe(0);

    // 3. The number is real: bounded, more than one value, and it never jumps
    // backwards *silently*. This channel is per stage — tesseract reports
    // `progress` beside a `status`, and `useOcrReader` writes both in the same
    // callback — so a 100% -> 23% reset is honest only while the surface also
    // changes the stage line it belongs to. Measured on this fixture: one reset,
    // at the "loading language traineddata" -> "recognizing text" handover.
    const measured = run
      .filter((frame) => frame.percent !== null)
      .map((frame) => frame);
    expect(measured.length, "inference produced measured frames").toBeGreaterThan(
      0,
    );
    const resets: string[] = [];
    for (let i = 1; i < measured.length; i += 1) {
      const previous = measured[i - 1];
      const current = measured[i];
      if (!previous || !current) continue;
      expect(current.percent, `percent ${current.percent} in range`).toBeLessThanOrEqual(
        100,
      );
      if ((current.percent ?? 0) < (previous.percent ?? 0)) {
        resets.push(previous.percent + " -> " + current.percent);
        expect(
          current.stage,
          `a falling percentage (${previous.percent} -> ${current.percent}) must arrive with a new stage line, not inside "${previous.stage}"`,
        ).not.toBe(previous.stage);
      }
    }
    for (const frame of measured) {
      expect(frame.percent, `percent ${frame.percent} in range`).toBeGreaterThanOrEqual(
        1,
      );
    }
    expect(
      new Set(measured.map((frame) => frame.percent)).size,
      "the bar tracks a pass, not a single jump",
    ).toBeGreaterThan(1);
    // Recorded so the pass's shape is visible in the report: OCR's channel is
    // per stage, so a reset is expected at a handover and nowhere else.
    console.log(`OCR percentage resets: ${JSON.stringify(resets)}`);

    // 4. A bar needs a name; it has one the census can be checked against.
    const names = run
      .filter((frame) => frame.barAnywhere > 0)
      .map((frame) => frame.barLabel);
    expect(new Set(names), `bar names (${JSON.stringify(names)})`).toEqual(
      new Set(["OCR recognition progress"]),
    );

    // 5. Screen-reader traffic is the floor string, not the tick count.
    const announcements = await announcementsOf(page);
    expect(
      announcements.some((text) => text.includes("Processing...")),
      `the job announced itself (${JSON.stringify(announcements)})`,
    ).toBe(true);
    expect(
      announcements.filter((text) => /\d+%/.test(text)).length,
      `no percentage tick is announced (${JSON.stringify(announcements)})`,
    ).toBe(0);

    // QL-2: recognition now waits on a consent dialog, and the dialog is
    // deliberately not a progress surface — it has no `aria-busy` and no bar, so
    // the run above is the worker's own progress and starts after the user says
    // Download. The gate is therefore on this route's critical path, not beside it.
    expect(
      await consent.drain(),
      "the measured run was preceded by an explicit download consent",
    ).toBeGreaterThan(0);

    expect(realErrors(errors)).toEqual([]);
  });

  test("background removal stays labelled and never grows a number", async ({
    page,
  }) => {
    test.setTimeout(240_000);
    const errors = trackErrors(page);
    await page.addInitScript(TRACE_SCRIPT);
    await page.addInitScript(ANNOUNCE_SCRIPT);

    await page.goto(appUrl("/background-remover"));
    // QB-4's balanced default is a MediaPipe tier, so this job now waits on the
    // consent dialog inside its own labelled "Preparing local runtime..." window.
    const consent = autoDownloadModels(page);

    await expect(
      page.locator("[aria-busy='true']"),
      "no progress surface before a job",
    ).toHaveCount(0);
    await expect(
      page.getByRole("progressbar"),
      "and no bar",
    ).toHaveCount(0);

    await uploadImage(page, FIXTURES.sampleBefore);
    // The anchor is the app's own file-`change` moment, recorded inside the page.
    // Both test-side alternatives were falsified by measurement: taken after
    // `uploadImage()` returned the surface was already mounted (mount at -17ms, a
    // coverage share over 100%); taken before it, the Playwright file-input round
    // trip was charged to the app (mount at +252ms, coverage 58%).
    const jobStart = await jobStartOf(page);

    // The completion anchor is the result summary, not the export button: the
    // Export buttons enable on `!hasImage` alone, so they are live long before
    // the canvas has composited — the lesson already recorded in
    // `background-remover.spec.ts`.
    await expect(
      page.getByText("Preview", { exact: true }),
      "the removal result renders",
    ).toBeAttached({ timeout: 120_000 });
    await expect(
      page.locator("[aria-busy='true']"),
      "the progress surface unmounts with the job",
    ).toHaveCount(0, { timeout: 20_000 });

    const trace = await traceOf(page);
    const run = runningRun(trace);

    expect(
      run.length,
      `the job was sampled across several states (${JSON.stringify(
        run.map((frame) => [frame.t, frame.stage]),
      )})`,
    ).toBeGreaterThan(0);

    // 1. It is labelled, with a stage the job actually reached — never an
    // empty spinner card.
    const STAGES = /^(Preparing local runtime\.\.\.|Removing background)$/;
    for (const frame of run) {
      expect(frame.busy, `frame at ${frame.t}ms`).toBe(1);
      expect(frame.stage, `running frame at ${frame.t}ms is named`).toMatch(
        STAGES,
      );
    }

    // 2. THE claim this arm exists for: no quantity channel, so no bar — not
    // on the surface, not anywhere in the document, on any frame of the run.
    for (const frame of trace) {
      expect(
        frame.barAnywhere,
        `no bar at ${frame.t}ms (stage "${frame.stage}")`,
      ).toBe(0);
    }

    // 3. The surface covers the whole visible job. Before IN-05 the overlay
    // mounted only for the tail of the run (the 180 ms debounce and the
    // segmentation handover showed nothing over the preview), so two things are
    // claimed: nothing drops out between the first and last running frame, and
    // the mount-to-unmount window is materially wider than that tail. The pre
    // fix shape is re-measured under this same anchor as a revert arm
    // (`reports/80`), because the 165ms/407ms figures in `reports/79` came from a
    // test-side clock and are not comparable with a page-side one.
    expect(
      run.filter((frame) => frame.busy === 0).length,
      "the labelled surface never drops out mid-job",
    ).toBe(0);
    const mount = run[0];
    const unmount = trace.find(
      (frame) => frame.busy === 0 && frame.t > (mount?.t ?? 0),
    );
    expect(
      unmount,
      `the surface unmounted after mounting at ${mount?.t}ms (trace: ${JSON.stringify(
        trace,
      )})`,
    ).toBeDefined();
    // 3a. It opens the job rather than only closing it: from the file the app
    // accepted to the mounted surface there is no unlabeled wait.
    expect(
      (mount?.t ?? 0) - jobStart,
      `the surface mounted at +${Math.round(
        (mount?.t ?? 0) - jobStart,
      )}ms of the job`,
    ).toBeLessThan(300);

    // 3b. And it spans the job, not just its tail. Coverage is a share of the
    // wait, not an absolute duration: a 400 ms job cannot hold a 600 ms surface.
    const waited = (unmount?.t ?? 0) - jobStart;
    const covered = (unmount?.t ?? 0) - (mount?.t ?? 0);
    console.log(
      `background removal: mounted +${Math.round(
        (mount?.t ?? 0) - jobStart,
      )}ms, covered ${Math.round(covered)}ms of the ${Math.round(
        waited,
      )}ms wait (${(100 * covered) / waited}%)`,
    );
    expect(
      covered / waited,
      `the labelled surface covered ${Math.round(
        covered,
      )}ms of the ${Math.round(waited)}ms the user waited`,
    ).toBeGreaterThan(0.8);

    // 4. And the job that has no number still says so where a screen reader
    // will hear it.
    const announcements = await announcementsOf(page);
    expect(
      announcements.some((text) => text.includes("Processing...")),
      `the job announced itself (${JSON.stringify(announcements)})`,
    ).toBe(true);

    expect(
      await consent.drain(),
      "the download inside that labelled window was asked for",
    ).toBeGreaterThan(0);

    expect(realErrors(errors)).toEqual([]);
  });
});
