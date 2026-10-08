import { expect, test, type Page } from "@playwright/test";
import { appUrl, autoDownloadModels, FIXTURES, realErrors, trackErrors } from "../helpers/app";
import { uploadImage } from "../helpers/upload";
import {
  installNullBlobGate,
  setNullBlobGate,
} from "../helpers/encodeFailure";

/**
 * IN-08: the announce contract, observed at the surface that speaks it.
 *
 * `tests/unit/announce-ownership.test.ts` guards *ownership* — which files may
 * build a download anchor, which features reach a live region at all. That
 * layer cannot see whether the flag actually flips or the region actually
 * mutates, and a hook line that exists but never fires is exactly the failure
 * IN-08 was opened for. So this file does the opposite job: it drives the real
 * page, performs the real action, and reads what the `role="status"` region
 * held over time.
 *
 * The census that produced these arms (`reports/88` §1) found that silence is a
 * property of a **verb**, not of a feature: four sentences exist — the three
 * below plus the closer PG-23 gave `processing` — and a tool
 * can be loud about one and mute about the next. Each arm therefore names the
 * verbs *that route owes*, derived from what the built app paints:
 *
 *   `processing` — the route paints a processing spinner of its own
 *   `exporting`  — the route's export takes time and paints busy
 *   `download`   — the route hands the browser a file
 *
 * The recorder is the same MutationObserver the D1 floor uses
 * (`a11y-floor.spec.ts`): a `Processing...` that lasts one render is invisible
 * to polling, and every one of these messages lasts about one render.
 */

const RECORDER_SCRIPT = `
  (() => {
    const texts = (window.__announcements = []);
    const attach = () => {
      const region = document.querySelector('[role="status"]');
      if (!region) { requestAnimationFrame(attach); return; }
      texts.push(region.textContent || "");
      new MutationObserver(() => texts.push(region.textContent || ""))
        .observe(region, { childList: true, characterData: true, subtree: true });
    };
    attach();
  })();
`;

function announced(page: Page): Promise<string[]> {
  return page.evaluate(
    () => (window as unknown as { __announcements: string[] }).__announcements,
  );
}

type Arm = {
  route: string;
  fixture: string;
  /** Accessible name of the control that must produce the download. */
  exportName: RegExp;
  processing: boolean;
  exporting: boolean;
  /**
   * Files this click must hand over. Reading the announcement list as soon as
   * the *first* sentence appears would record one handover and call it coverage,
   * so every arm states the count it expects and the arm below waits past the
   * tail before reading the sentences.
   */
  downloadCount: number;
  /** Some routes need a beat after upload before the export is meaningful. */
  settleMs?: number;
};

const ARMS: Arm[] = [
  {
    // Both halves were measured empty before `reports/88`: the conversion
    // painted "Converting to SVG..." with no live region, and the export built
    // its own anchor.
    route: "/svg-converter",
    fixture: FIXTURES.smallImage,
    exportName: /^Download SVG$/,
    processing: true,
    exporting: false,
    downloadCount: 1,
    settleMs: 2_500,
  },
  {
    // Extraction is async (`exifr`) and paints "Reading with <method>".
    route: "/metadata-viewer",
    fixture: FIXTURES.gpsImage,
    exportName: /^Download JSON$/,
    processing: true,
    exporting: false,
    downloadCount: 1,
    settleMs: 2_500,
  },
  {
    // Six downloads from one click, none of them announced before the fold, and
    // five of the six filenames were superseded in the region within 460 ms of
    // being said. PG-33 folded the loop into one container (`reports/114`), so
    // the route now owes the handover sentence once — which is the shape the
    // arm was always trying to reach.
    route: "/ico-converter",
    fixture: FIXTURES.textImage,
    exportName: /^Download ICO/,
    processing: false,
    exporting: true,
    downloadCount: 1,
    settleMs: 2_500,
  },
  {
    route: "/app-icon-generator",
    fixture: FIXTURES.smallImage,
    exportName: /^Download ZIP$/,
    processing: false,
    exporting: true,
    downloadCount: 1,
    settleMs: 2_500,
  },
  {
    // The control that was already loud about two verbs and mute about the
    // third: `flight.tryBegin()` announced "Exporting..." while the hand-rolled
    // anchor swallowed the filename.
    route: "/lowres-generator",
    fixture: FIXTURES.smallImage,
    exportName: /^PNG/,
    processing: true,
    exporting: true,
    downloadCount: 1,
    settleMs: 2_500,
  },
];

test.describe("the announce verbs, at the routes that owe them", () => {
  for (const arm of ARMS) {
    test(`${arm.route} speaks the verbs it performs`, async ({ page }) => {
      const errors = trackErrors(page);
      await page.addInitScript(RECORDER_SCRIPT);
      await page.goto(appUrl(arm.route));

      const region = page.locator('[role="status"]');
      await expect(region, "the shell live region is mounted").toBeAttached();
      await expect(region).toHaveAttribute("aria-live", "polite");

      await uploadImage(page, arm.fixture);
      await page.waitForTimeout(arm.settleMs ?? 1_500);

      const afterUpload = await announced(page);
      if (arm.processing) {
        expect(
          afterUpload.some((text) => text.includes("Processing...")),
          `upload painted busy but ${arm.route} announced ${JSON.stringify(afterUpload)}`,
        ).toBe(true);
      }

      const button = page.getByRole("button", { name: arm.exportName });
      await expect(button.first(), "export control is enabled").toBeEnabled({
        timeout: 30_000,
      });

      const downloads: string[] = [];
      page.on("download", (download) =>
        downloads.push(download.suggestedFilename()),
      );
      await button.first().click();
      await expect
        .poll(() => downloads.length, {
          timeout: 60_000,
          message: `${arm.downloadCount} file(s) handed over`,
        })
        .toBe(arm.downloadCount);
      // Wait past the tail so a late sentence is not recorded as missing and an
      // extra one as absent. This beat used to be earned by `/ico-converter`,
      // which paced one anchor-click per size 80 ms apart; PG-33 folded that
      // export into a single container (`reports/114`) and the wait is now
      // generic tail-settling.
      await page.waitForTimeout(1_500);

      const all = await announced(page);
      console.log(
        `${arm.route} sequence: ${JSON.stringify(all)} downloads: ${downloads.length}`,
      );

      // PG-37: the release must not blank the region on the way to naming the
      // file. The recorder's first entry is the region's mount state, which is
      // legitimately empty; what is never allowed is an empty *mutation*.
      const firstSpoken = all.findIndex((text) => text !== "");
      expect(
        (firstSpoken === -1 ? [] : all.slice(firstSpoken)).filter(
          (text) => text === "",
        ),
        `a sentence withdrawn during a successful handover: ${JSON.stringify(all)}`,
      ).toEqual([]);

      if (arm.exporting) {
        expect(
          all.some((text) => text.includes("Exporting...")),
          `the export start was announced as ${JSON.stringify(all)}`,
        ).toBe(true);
      }
      const handovers = all.filter((text) => text.includes("Download started:"));
      expect(
        handovers.length,
        `one handover sentence per file, saw ${JSON.stringify(handovers)}`,
      ).toBe(arm.downloadCount);
      for (const name of downloads) {
        expect(
          handovers.some((text) => text.includes(name)),
          `${name} was named in the live region`,
        ).toBe(true);
      }

      expect(realErrors(errors)).toEqual([]);
    });
  }
});

/**
 * PG-23 / EV-157. Every other arm in this file asks whether a sentence was
 * *said*; this one asks whether it was ever **unsaid**. The application pass
 * found that 16 of 23 driven routes left `Processing...` in the region after the
 * job had provably finished — a screen-reader user learns a job started and
 * never learns it stopped, because no owner had a terminal sentence to speak.
 *
 * It also carries the coalescing half (EV-159): the same probe measured 12
 * live-region mutations for 12 slider nudges *before* this fix, so the burst
 * assertion is what stops the closer from doubling the noise instead of
 * collapsing it.
 */
test("/image-to-line-art closes the sentence it opened, and a burst says it once", async ({
  page,
}) => {
  const errors = trackErrors(page);
  await page.addInitScript(RECORDER_SCRIPT);
  await page.goto(appUrl("/image-to-line-art"));

  const strip = (texts: string[]): string[] =>
    texts.map((text) => text.replace(/[\u200B]/g, ""));

  await uploadImage(page, FIXTURES.smallImage);
  await page.waitForTimeout(2_500);

  const afterUpload = strip(await announced(page));
  expect(
    afterUpload.some((text) => text.includes("Processing...")),
    `the start sentence, saw ${JSON.stringify(afterUpload)}`,
  ).toBe(true);
  expect(
    afterUpload.at(-1),
    `the region settles on the closer, saw ${JSON.stringify(afterUpload)}`,
  ).toContain("Processing complete.");

  const slider = page.locator('input[type="range"]').first();
  await expect(slider).toBeEnabled();
  const before = (await announced(page)).length;
  // 300 ms apart: longer than one preview job, shorter than the settle window.
  // That is the regime EV-159 measured — the pre-fix hook produced a mutation
  // per nudge here — and pressing back-to-back does not reach it, because the
  // flag never falls between rises and every design looks coalesced.
  for (let nudge = 0; nudge < 10; nudge += 1) {
    await slider.press("ArrowRight");
    await page.waitForTimeout(300);
  }
  await page.waitForTimeout(2_500);

  const burst = strip((await announced(page)).slice(before));
  const starts = burst.filter((text) => text.includes("Processing..."));
  console.log(
    `/image-to-line-art 10 nudges → ${burst.length} mutations, ${JSON.stringify(burst)}`,
  );
  expect(
    starts.length,
    `one slider session is one episode, saw ${starts.length} start sentences: ${JSON.stringify(burst)}`,
  ).toBeLessThanOrEqual(2);
  expect(
    strip(await announced(page)).at(-1),
    "the region is not left on a start sentence",
  ).toContain("Processing complete.");

  expect(realErrors(errors)).toEqual([]);
});

/**
 * The `/face-blur` variant of EV-157 said the opposite thing to the strand: the
 * region held `Processing...` while the tool was *waiting for a click*, so it
 * misinformed by claiming work that had already finished. That reading was a
 * claim about a state, not about a sentence, and PG-23's remedy only holds for
 * it if `isBusy` (`useFaceBlur.ts:305`, `isDetecting || isRendering`) really
 * drops when detection completes — so this route is driven rather than argued.
 * If it passes, no third verb was needed: idle-after-job is exactly what the
 * closer says.
 */
test("/face-blur says the job ended when it ends and the tool waits on the user", async ({
  page,
}) => {
  const errors = trackErrors(page);
  await page.addInitScript(RECORDER_SCRIPT);
  await page.goto(appUrl("/face-blur"));
  const consent = autoDownloadModels(page);

  await uploadImage(page, FIXTURES.facePhoto);
  const exportButton = page.getByRole("button", { name: "PNG", exact: true });
  await expect(exportButton.first(), "detection finished").toBeEnabled({
    timeout: 60_000,
  });
  await page.waitForTimeout(1_500);

  const all = (await announced(page)).map((text) => text.replace(/[\u200B]/g, ""));
  console.log(`/face-blur sequence: ${JSON.stringify(all)}`);
  expect(
    all.at(-1),
    `waiting on the user is not "processing": ${JSON.stringify(all)}`,
  ).toContain("Processing complete.");

  // The closer still has to be the last thing said even though the run now
  // pauses on the consent dialog: agreeing to a download is not a job, so it
  // earns no announcement of its own.
  expect(
    await consent.drain(),
    "detection reached the gate before it reached MediaPipe",
  ).toBeGreaterThan(0);
  expect(realErrors(errors)).toEqual([]);
});

/**
 * pdf-converter is the arm that decides a *question*, not a passing grade: its
 * preview toolbar paints a spinner driven by the export flag, and the feature
 * announced that flag with the generic `Processing...`. After the fold the
 * shared funnel also says `Exporting...`. Two sentences for one stage is the
 * failure mode this spec exists to catch, so the sequence is asserted as a
 * set, not merely recorded.
 */
test("/pdf-converter reports its export once, then names the file", async ({
  page,
}) => {
  const errors = trackErrors(page);
  await page.addInitScript(RECORDER_SCRIPT);
  await page.goto(appUrl("/pdf-converter"));

  await uploadImage(page, FIXTURES.smallImage);
  const button = page.getByRole("button", { name: /Download PDF/ });
  await expect(button.first()).toBeEnabled({ timeout: 30_000 });

  page.on("download", () => undefined);
  await button.first().click();
  await page.waitForFunction(
    () =>
      (window as unknown as { __announcements: string[] }).__announcements.some(
        (text) => text.includes("Download started:"),
      ),
    undefined,
    { timeout: 30_000 },
  );

  const all = (await announced(page)).filter((text) => text !== "");
  console.log(`/pdf-converter sequence: ${JSON.stringify(all)}`);

  const busy = all.filter(
    (text) => text.includes("Exporting...") || text.includes("Processing..."),
  );
  expect(
    busy.map((text) => (text.includes("Exporting...") ? "exporting" : "processing")),
    "one busy sentence for the one busy stage",
  ).toEqual(["exporting"]);
  expect(
    all.some((text) => /Download started: .*\.pdf/.test(text)),
    "the delivered file is named",
  ).toBe(true);

  expect(realErrors(errors)).toEqual([]);
});

/**
 * PG-37 / EV-167: the export verb's other half, driven where PG-23's strand was
 * driven — from the region's point of view.
 *
 * `tryBegin()` says "Exporting...". An export that hands over a file replaces
 * that promise with `Download started: <file>`; an export that *fails* replaces
 * it with nothing, because `end()` released the lock and spoke no word. The
 * failure itself is reported honestly by the feature's `role="alert"` banner, so
 * the polite region was left holding the one sentence the run had just
 * contradicted. Measured stranded on four routes before the closer landed:
 * `/image-to-ansi-art`, `/image-compressor`, `/ico-converter`,
 * `/image-resizer` (`reports/115`).
 *
 * The induction is the one `export-failure-banner.spec.ts` already proves —
 * `tests/helpers/encodeFailure.ts` wraps `canvas.toBlob` so it hands back the
 * browser's own null verdict on demand, armed only after the preview has
 * settled. The healthy second click is not a convenience — it is what
 * distinguishes a retired sentence from a muted one.
 */
const JPG_FAILURE =
  "Failed to export as JPG. The format may not be supported by your browser.";

test("/image-compressor withdraws the export promise it could not keep, and says it again next time", async ({
  page,
}) => {
  test.setTimeout(180_000);
  const errors = trackErrors(page);
  await page.addInitScript(RECORDER_SCRIPT);
  await installNullBlobGate(page);

  await page.goto(appUrl("/image-compressor"));
  await uploadImage(page, FIXTURES.textImage);

  const jpg = page.getByRole("button", { name: "JPG", exact: true });
  await expect(jpg, "the format control unlocks").toBeEnabled({
    timeout: 60_000,
  });

  const downloads: string[] = [];
  page.on("download", (download) => {
    downloads.push(download.suggestedFilename());
    download.cancel().catch(() => undefined);
  });

  await setNullBlobGate(page, true);
  await jpg.click();
  await expect(
    page.getByRole("alert"),
    "the failure is reported where failures are reported",
  ).toHaveText(JPG_FAILURE, { timeout: 60_000 });
  expect(downloads, "no file was handed over").toEqual([]);
  await page.waitForTimeout(1_000);

  const strip = (texts: string[]): string[] =>
    texts.map((text) => text.replace(/[\u200B]/g, ""));
  const failed = strip(await announced(page));
  console.log(`/image-compressor failed-export sequence: ${JSON.stringify(failed)}`);
  expect(
    failed.some((text) => text.includes("Exporting...")),
    `the start was announced, saw ${JSON.stringify(failed)}`,
  ).toBe(true);
  expect(
    failed.at(-1),
    `the region is not left promising a file: ${JSON.stringify(failed)}`,
  ).toBe("");

  // The healthy retry: the retire must not have muted the verb, and the run
  // that succeeds still ends on the handover it names.
  await setNullBlobGate(page, false);
  await jpg.click();
  await expect
    .poll(() => downloads.length, { timeout: 60_000, message: "the retry delivers" })
    .toBe(1);
  await page.waitForTimeout(1_500);

  const retried = strip(await announced(page));
  console.log(`/image-compressor retry sequence: ${JSON.stringify(retried)}`);
  expect(
    retried.filter((text) => text.includes("Exporting...")).length,
    `"Exporting..." is available again after a retire: ${JSON.stringify(retried)}`,
  ).toBe(2);
  expect(
    retried.at(-1),
    `the run that delivered names its file: ${JSON.stringify(retried)}`,
  ).toContain(`Download started: ${downloads[0]}`);

  // The healthy-page claim, which for this route is stricter than the three
  // banner specs' "exactly one logged error": `useImageCompressor` reports an
  // encode failure through `setFileError` and logs nothing, so a console error
  // here would be an unhandled rejection escaping the click handler. Every
  // other arm in this file already reads it this way.
  expect(realErrors(errors)).toEqual([]);
});
