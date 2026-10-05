import { expect, test, type Page } from "@playwright/test";
import { appUrl, FIXTURES, realErrors, trackErrors } from "../helpers/app";
import { uploadImage } from "../helpers/upload";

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
 * property of a **verb**, not of a feature: three sentences exist, and a tool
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
   * Files this click must hand over. `ico` loops its selected sizes, so reading
   * the announcement list as soon as the *first* sentence appears would record
   * one of six and call it coverage.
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
    // Six downloads from one click, none of them announced before the fold.
    route: "/ico-converter",
    fixture: FIXTURES.textImage,
    exportName: /^Download ICO/,
    processing: false,
    exporting: true,
    downloadCount: 6,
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
      // The ico loop paces itself 80 ms apart; wait past the tail so a late
      // sentence is not recorded as missing and an extra one as absent.
      await page.waitForTimeout(1_500);

      const all = await announced(page);
      console.log(
        `${arm.route} sequence: ${JSON.stringify(all)} downloads: ${downloads.length}`,
      );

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
