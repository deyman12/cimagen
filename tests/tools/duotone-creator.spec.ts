import { expect, test, type Page } from "@playwright/test";
import { appUrl, FIXTURES, realErrors, trackErrors } from "../helpers/app";
import { uploadFile } from "../helpers/upload";
import {
  canvasSignature,
  downloadBytes,
  expectPixelsChanged,
  fingerprintImage,
  waitForNewRender,
  waitForRenderQuiet,
  type ArtifactFingerprint,
} from "../helpers/artifact";

/**
 * PG-31 — the per-tool contract for `/duotone-creator`.
 *
 * `shared-export-card`, `paste-image`, `a11y-floor`, `export-formats` and
 * `per-format-export-flag` all visit this route; none of them asks what the tool
 * is for. Its whole promise is the four filter modes, and until now nothing
 * proved that picking one produces a different picture — the modes could have been
 * four labels on one fixed render and every existing spec would have stayed green.
 *
 * Measured on the built app (`.scratch/pg31-export-probe.mjs`,
 * `.scratch/pg31-controls-probe.mjs`): with a 128×128 upload the export is
 * 128×128, the suggested filename carries the mode
 * (`duotone_original_small-image.png`, `duotone_reverse_small-image.png`), and
 * Original and Reverse are different pictures at the same size.
 *
 * This hook is where the stale-frame mechanism is clearest, which is why the waits
 * below are written out rather than hidden in a helper: the export card is
 * `disabled: !imageSrc` (`useDuotoneCreator.ts:184`) while the picture is drawn
 * 150 ms later through an async decode (`:104`). Clicking the instant the button
 * enables therefore downloads the browser's untouched 300×150 canvas — measured on
 * the first PG-31 run, where `Original` came back 300×150. That is PG-35, not this
 * spec's subject; this spec's subject is the four modes.
 */

const MODES = ["Original", "Classic", "Reverse", "Classic & Reverse"] as const;

type Shot = {
  mode: (typeof MODES)[number];
  name: string;
  fingerprint: ArtifactFingerprint;
  /** Canvas signature the repaint settled on, for the next mode to compare with. */
  rendered: string;
};

const pngButton = (page: Page) =>
  page.getByRole("button", { name: "PNG", exact: true });

async function openDuotone(page: Page): Promise<string> {
  await page.goto(appUrl("/duotone-creator"), { waitUntil: "domcontentloaded" });
  await expect(
    page.getByText("Upload an image to see preview"),
    "the empty page promises a preview it cannot yet make",
  ).toBeVisible({ timeout: 20_000 });
  const atRest = await canvasSignature(page);
  await uploadFile(page, FIXTURES.smallImage);
  await expect(
    pngButton(page),
    "export enables once an image is uploaded",
  ).toBeEnabled({ timeout: 30_000 });
  return waitForNewRender(page, atRest, "the upload paints the duotone canvas");
}

async function exportMode(
  page: Page,
  mode: (typeof MODES)[number],
  previous: string,
): Promise<Shot> {
  await page.getByRole("button", { name: mode, exact: true }).click();
  const rendered = await waitForNewRender(page, previous, `${mode} repaints`);
  return downloadMode(page, mode, rendered);
}

/** The frame the page is already showing, which needs no repaint to be true. */
async function exportAtRest(page: Page): Promise<Shot> {
  const rendered = await waitForRenderQuiet(page, "the default filter");
  return downloadMode(page, "Original", rendered);
}

async function downloadMode(
  page: Page,
  mode: (typeof MODES)[number],
  rendered: string,
): Promise<Shot> {
  await expect
    .poll(() => pngButton(page).isEnabled(), {
      message: `${mode} finished re-rendering`,
    })
    .toBe(true);
  const file = await downloadBytes(page, () => pngButton(page).click(), {
    extension: "png",
  });
  return {
    mode,
    name: file.name,
    rendered,
    fingerprint: await fingerprintImage(page, file.bytes),
  };
}

test.describe("duotone-creator: the tool surface", () => {
  test("the four filter modes are four pictures, not one picture and four labels", async ({
    page,
  }) => {
    test.setTimeout(150_000);
    const errors = trackErrors(page);
    let rendered = await openDuotone(page);

    const shots: Shot[] = [];
    for (const mode of MODES) {
      // "Original" is the hook's own default (`useDuotoneCreator.ts:36`), so the
      // canvas the upload settled is already that picture and clicking the button
      // again repaints nothing. It is exported as the at-rest frame instead.
      const shot =
        mode === "Original"
          ? await exportAtRest(page)
          : await exportMode(page, mode, rendered);
      rendered = shot.rendered;
      shots.push(shot);
    }

    for (const shot of shots) {
      expect(
        shot.fingerprint.width,
        `${shot.mode} keeps the uploaded width`,
      ).toBe(128);
      expect(
        shot.fingerprint.height,
        `${shot.mode} keeps the uploaded height`,
      ).toBe(128);
      expect(shot.name, `${shot.mode} exports a png`).toMatch(/\.png$/);
    }

    // The mode word is the only place the choice is written into the file, so a
    // user with four downloads can tell them apart. Measured for the two modes the
    // probe drove (`original`, `reverse`); the other two are only required to give
    // a filename of their own.
    expect(shots[0]!.name, "Original names itself").toContain("original");
    expect(shots[2]!.name, "Reverse names itself").toContain("reverse");
    expect(
      new Set(shots.map((shot) => shot.name)).size,
      "four modes, four different filenames",
    ).toBe(MODES.length);

    const checksums = new Set(shots.map((shot) => shot.fingerprint.checksum));
    expect(
      checksums.size,
      `every mode must be its own picture: ${shots
        .map((shot) => `${shot.mode}=${shot.fingerprint.checksum}`)
        .join(", ")}`,
    ).toBe(MODES.length);

    expect(realErrors(errors), "no console or network failures").toEqual([]);
  });

  test("a mode is a recolour, not a resize", async ({ page }) => {
    test.setTimeout(120_000);
    const rendered = await openDuotone(page);

    const classic = await exportMode(page, "Classic", rendered);
    const reverse = await exportMode(page, "Reverse", classic.rendered);
    expect(
      [reverse.fingerprint.width, reverse.fingerprint.height],
      "switching mode leaves the canvas the size the upload made it",
    ).toEqual([classic.fingerprint.width, classic.fingerprint.height]);
    expectPixelsChanged(classic.fingerprint, reverse.fingerprint, "Classic to Reverse");
  });
});
