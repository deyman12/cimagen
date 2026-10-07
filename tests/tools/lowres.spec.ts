import { expect, test } from "@playwright/test";
import { appUrl, realErrors, trackErrors } from "../helpers/app";
import {
  downloadBytes,
  expectPixelsChanged,
  expectRepaintGate,
  fingerprintImage,
} from "../helpers/artifact";
import { uploadImage } from "../helpers/upload";
import { expectDownload } from "../helpers/downloads";
import { FIXTURES } from "../helpers/app";

// Regression (Phase 06 / A4): degradeImage's JPEG-artifact step encodes via
// canvas.toBlob + an object URL. It historically created the URL and never
// revoked it, leaking one URL (and its Blob) per processing run — and every
// settings change reruns the preview pipeline. The counters installed below
// wrap createObjectURL/revokeObjectURL so a future regression that drops the
// revoke fails this test.

type UrlCounters = { created: number; revoked: number };

const COUNTER_SCRIPT = `
  (() => {
    const s = window.__urlCounters = { created: 0, revoked: 0 };
    const co = URL.createObjectURL.bind(URL);
    URL.createObjectURL = (b) => { s.created++; return co(b); };
    const ro = URL.revokeObjectURL.bind(URL);
    URL.revokeObjectURL = (u) => { s.revoked++; return ro(u); };
  })();
`;

async function counters(page: import("@playwright/test").Page): Promise<UrlCounters> {
  return page.evaluate(() => ({
    created: (window as unknown as { __urlCounters: UrlCounters }).__urlCounters.created,
    revoked: (window as unknown as { __urlCounters: UrlCounters }).__urlCounters.revoked,
  }));
}

/** Wait for one further processing run to finish: a new URL created and every created URL revoked. */
async function waitForSettledRun(
  page: import("@playwright/test").Page,
  previousCreated: number,
): Promise<void> {
  await page.waitForFunction(
    ([start]) => {
      const s = (
        window as unknown as { __urlCounters: UrlCounters }
      ).__urlCounters;
      return s.created > (start ?? 0) && s.created === s.revoked;
    },
    [previousCreated],
    { timeout: 30_000 },
  );
}

test.describe("low-res generator", () => {
  test("preview reruns revoke every object URL they create", async ({ page }) => {
    test.setTimeout(120_000);
    const errors = trackErrors(page);
    await page.addInitScript(COUNTER_SCRIPT);
    await page.goto(appUrl("/lowres-generator"));

    await uploadImage(page, FIXTURES.smallImage);
    const previewLabel = page.getByText(/Preview \d+ x \d+/);
    await expect(previewLabel, "first preview processes").toBeVisible({
      timeout: 30_000,
    });

    let seen = await counters(page);
    expect(seen.created, "JPEG-artifact step creates an object URL").toBeGreaterThan(0);
    expect(seen.revoked, "the URL is revoked when the decode settles").toBe(seen.created);

    // Rerun the pipeline several times through the real UI paths: the level
    // slider and the effect checkboxes all retrigger degradeImage (180 ms
    // debounced), and each run performs the JPEG-artifact encode. Wait for
    // each run to settle (a fresh URL created, then fully revoked) before the
    // next interaction so the debounced reruns do not coalesce.
    let before = seen.created;

    const level = page.locator('input[type="range"]').first();
    await level.click();
    await waitForSettledRun(page, before);
    before = (await counters(page)).created;

    await page.keyboard.press("ArrowRight");
    await waitForSettledRun(page, before);
    before = (await counters(page)).created;

    // The checkbox input is visually hidden (sr-only); users toggle it via its
    // label, so click the label text.
    const blurLabel = page.getByText("Add blur", { exact: true });
    await blurLabel.click();
    await waitForSettledRun(page, before);
    before = (await counters(page)).created;

    await blurLabel.click();
    await waitForSettledRun(page, before);

    seen = await counters(page);
    expect(seen.created, "each rerun created its own URL").toBeGreaterThanOrEqual(4);
    expect(seen.revoked, "no URL survives its processing run").toBe(seen.created);

    // The processed result is still functional end-to-end.
    await expectDownload(
      page,
      () => page.getByRole("button", { name: "JPG", exact: true }).click(),
      { extension: "jpg" },
    );
    // downloadBlob revokes on a 100 ms timer; let it settle before the live check.
    await page.waitForTimeout(500);
    seen = await counters(page);
    expect(seen.revoked, "export URLs are revoked too").toBe(seen.created);

    expect(realErrors(errors)).toEqual([]);
  });

  /**
   * PG-38 read this list off the shared owner and kept only the order local. The
   * rerun arm above asks for `JPG` by name, so it could not see a reorder — the
   * one thing the fold promised would not happen. The unit guard pins the same
   * order in source; this is the visible half of the claim.
   */
  test("the three export buttons are offered in this tool's order", async ({
    page,
  }) => {
    const errors = trackErrors(page);
    await page.goto(appUrl("/lowres-generator"));

    const jpg = page.getByRole("button", { name: "JPG", exact: true });
    await expect(jpg, "the export row renders").toBeVisible({ timeout: 20_000 });
    const labels = await page
      .getByRole("button", { name: /^(JPG|PNG|WEBP)$/ })
      .allTextContents();
    expect(
      labels.map((label) => label.trim()),
      "the row a user reads left to right",
    ).toEqual(["JPG", "PNG", "WEBP"]);
    expect(realErrors(errors)).toEqual([]);
  });

  /**
   * PG-39 measured this route at **76–87 ms of open-but-stale** and it is the case
   * that proves this guard's two arms are two and not one: the gate *already* named
   * `preview.isProcessing` (`useLowResGenerator.ts:175`), so the expression was
   * honest while the placement was not — the flag rose inside the timer, which left
   * the 180 ms window uncovered and shipped `lowres-face-photo.png` carrying another
   * file's sha `6a6bf49d`.
   */
  test("the gate closes for the debounce, and the next JPG is the new degrade", async ({
    page,
  }) => {
    test.setTimeout(180_000);
    const errors = trackErrors(page);
    await page.goto(appUrl("/lowres-generator"));

    await uploadImage(page, FIXTURES.smallImage);

    // All three buttons rename to `Processing...` while the flag is up, so the
    // locator has to survive both states; `.first()` is the JPG because the row
    // order above is pinned by the test this describe already carries.
    const jpg = page
      .getByRole("button", { name: /^(JPG|Processing\.\.\.)$/ })
      .first();
    await expect(jpg, "export unlocks").toBeEnabled({ timeout: 60_000 });

    const before = await fingerprintImage(
      page,
      (await downloadBytes(page, () => jpg.click(), { extension: "jpg" })).bytes,
      "image/jpeg",
    );

    await expectRepaintGate(
      jpg,
      () => page.getByLabel("Degradation level", { exact: true }).press("End"),
      "/lowres-generator level",
    );

    const after = await fingerprintImage(
      page,
      (await downloadBytes(page, () => jpg.click(), { extension: "jpg" })).bytes,
      "image/jpeg",
    );
    expectPixelsChanged(before, after, "the export after the gate reopened");

    expect(realErrors(errors)).toEqual([]);
  });
});

