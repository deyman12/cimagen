import { expect, test, type Page } from "@playwright/test";
import { appUrl, realErrors, trackErrors } from "../helpers/app";
import { clickCheckboxLabel } from "../helpers/controls";
import {
  downloadBytes,
  expectPixelsChanged,
  expectRepaintGate,
  fingerprintImage,
  type ArtifactFingerprint,
} from "../helpers/artifact";

/**
 * PG-31 — the per-tool contract for `/bluearchive-logo`.
 *
 * This route is named in `shared-export-card`, `shared-color-field`,
 * `reset-defaults` and `paste-image`, always as a specimen of a shared owner —
 * including PG-26, which fixed *this tool's* reset and proved it with a counter.
 * Nothing pinned the logo itself: that the two words make the picture, that
 * "Transparent mode" makes the background transparent, that the offsets move the
 * composition. Measured on the built app (`.scratch/pg31-detail4.mjs`,
 * `.scratch/pg31-export-probe.mjs`): the page exports at rest — the default
 * "Blue"/"Archive" pair is a complete logo with no upload and no typing — at
 * 666×250; "XYZZZ" in the left field widens it to 789×250; the transparency
 * checkbox takes the bare pixels from 250 to 148,944; X Offset 120 repaints again
 * at the same size.
 *
 * Two harness facts this spec pays for. The export control used to enable on the
 * input state, so every mutation here owed a wait for the canvas to repaint; PG-35
 * moved that into the card, and `changeAndExport` below asserts the gate closing and
 * reopening instead of polling pixels. And `CreatorCheckbox`'s input is `sr-only`
 * under a wrapping `<label>` that intercepts pointer events, which is why the
 * transparency step clicks the card through `clickCheckboxLabel` rather than the
 * checkbox by role — the latter spent the full 150 s of this test's timeout on
 * interception retries before it.
 */

const downloadButton = (page: Page) =>
  page.getByRole("button", { name: "Download PNG", exact: true });

/** `prev:Left Text` — the caption is an unattached `<label>`, so `getByLabel` misses it. */
const leftText = (page: Page) => page.locator('main input[type="text"]').first();

async function openLogo(page: Page): Promise<ArtifactFingerprint> {
  await page.goto(appUrl("/bluearchive-logo"), { waitUntil: "domcontentloaded" });
  await expect(
    downloadButton(page),
    "the default words are already a logo once painted",
  ).toBeEnabled({ timeout: 30_000 });
  return downloadLogo(page);
}

async function downloadLogo(page: Page): Promise<ArtifactFingerprint> {
  const file = await downloadBytes(page, () => downloadButton(page).click(), {
    extension: "png",
  });
  return fingerprintImage(page, file.bytes);
}

async function changeAndExport(
  page: Page,
  what: string,
  change: () => Promise<void>,
): Promise<ArtifactFingerprint> {
  await expectRepaintGate(downloadButton(page), change, what);
  return downloadLogo(page);
}

test.describe("bluearchive-logo: the tool surface", () => {
  test("the two words are the logo — size and pixels both follow them", async ({
    page,
  }) => {
    test.setTimeout(120_000);
    const errors = trackErrors(page);
    const defaults = await openLogo(page);
    expect(defaults.width, "the default Blue/Archive composition").toBe(666);
    expect(
      defaults.height,
      "the banner shape does not move with the words",
    ).toBe(250);

    const widened = await changeAndExport(
      page,
      "the left word repaints",
      () => leftText(page).fill("XYZZZ"),
    );
    expect(
      widened.width,
      "a longer word makes a longer logo, not the same picture with new letters",
    ).toBe(789);
    expect(widened.height).toBe(250);
    expectPixelsChanged(defaults, widened, "Blue to XYZZZ");

    expect(realErrors(errors), "no console or network failures").toEqual([]);
  });

  test("transparent mode and the offset field do what their names say", async ({
    page,
  }) => {
    test.setTimeout(150_000);
    const errors = trackErrors(page);
    const opaque = await openLogo(page);
    expect(
      opaque.transparentPixels,
      "the default background is painted, so only the rounded corners are bare",
    ).toBeLessThan(1_000);

    const transparent = await changeAndExport(
      page,
      "transparent mode repaints",
      () => clickCheckboxLabel(page, /Transparent mode/),
    );
    expect(
      transparent.transparentPixels,
      `"Transparent mode" clears the field behind the letters (${transparent.transparentPixels} bare pixels of ${transparent.width * transparent.height})`,
    ).toBeGreaterThan(100_000);
    expect(
      transparent.width,
      "clearing the background is not a resize",
    ).toBe(opaque.width);
    expect(transparent.height).toBe(opaque.height);

    const shifted = await changeAndExport(
      page,
      "the offset repaints",
      () => page.getByLabel("X Offset").fill("120"),
    );
    expect(
      shifted.width,
      "the offset moves the composition, not the canvas",
    ).toBe(transparent.width);
    expectPixelsChanged(transparent, shifted, "X Offset 0 to 120");

    expect(realErrors(errors)).toEqual([]);
  });
});
