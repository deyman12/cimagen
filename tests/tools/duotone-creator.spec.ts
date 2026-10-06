import { expect, test, type Page } from "@playwright/test";
import { appUrl, FIXTURES, realErrors, trackErrors } from "../helpers/app";
import { uploadFile } from "../helpers/upload";
import {
  downloadBytes,
  expectPixelsChanged,
  expectRepaintGate,
  fingerprintImage,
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
 * This is the route where the stale-frame mechanism was clearest: the export card
 * used to read `disabled: !imageSrc` while the picture was drawn 150 ms later
 * through an async decode, so the first PG-31 run watched `Original` come back as
 * the browser's untouched 300×150 canvas. PG-35 closed that — the card now waits on
 * `isRendering`, which the render effect raises before it schedules the paint. The
 * specs here therefore use the button itself as the settle signal, and each mode
 * change asserts the gate closes on the way.
 */

const MODES = ["Original", "Classic", "Reverse", "Classic & Reverse"] as const;

type Shot = {
  mode: (typeof MODES)[number];
  name: string;
  fingerprint: ArtifactFingerprint;
};

const pngButton = (page: Page) =>
  page.getByRole("button", { name: "PNG", exact: true });

async function openDuotone(page: Page): Promise<void> {
  await page.goto(appUrl("/duotone-creator"), { waitUntil: "domcontentloaded" });
  await expect(
    page.getByText("Upload an image to see preview"),
    "the empty page promises a preview it cannot yet make",
  ).toBeVisible({ timeout: 20_000 });
  await uploadFile(page, FIXTURES.smallImage);
  await expect(
    pngButton(page),
    "export enables once the upload has been painted",
  ).toBeEnabled({ timeout: 30_000 });
}

/**
 * Picking a mode closes the export gate for the repaint and reopens it on the
 * finished frame, which is what makes the download below a claim about the mode
 * rather than about whichever frame happened to be on the canvas.
 */
async function exportMode(
  page: Page,
  mode: (typeof MODES)[number],
): Promise<Shot> {
  const button = pngButton(page);
  await expectRepaintGate(
    button,
    () => page.getByRole("button", { name: mode, exact: true }).click(),
    `${mode} repaints`,
  );
  return downloadMode(page, mode);
}

/** The frame the page is already showing: no repaint is owed, so no gate closes. */
async function exportAtRest(page: Page): Promise<Shot> {
  return downloadMode(page, "Original");
}

async function downloadMode(
  page: Page,
  mode: (typeof MODES)[number],
): Promise<Shot> {
  const file = await downloadBytes(page, () => pngButton(page).click(), {
    extension: "png",
  });
  return {
    mode,
    name: file.name,
    fingerprint: await fingerprintImage(page, file.bytes),
  };
}

test.describe("duotone-creator: the tool surface", () => {
  test("the four filter modes are four pictures, not one picture and four labels", async ({
    page,
  }) => {
    test.setTimeout(150_000);
    const errors = trackErrors(page);
    await openDuotone(page);

    const shots: Shot[] = [];
    for (const mode of MODES) {
      // "Original" is the hook's own default (`useDuotoneCreator.ts:36`), so the
      // canvas the upload settled is already that picture and clicking the button
      // again repaints nothing. It is exported as the at-rest frame instead.
      shots.push(
        mode === "Original"
          ? await exportAtRest(page)
          : await exportMode(page, mode),
      );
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
    await openDuotone(page);

    const classic = await exportMode(page, "Classic");
    const reverse = await exportMode(page, "Reverse");
    expect(
      [reverse.fingerprint.width, reverse.fingerprint.height],
      "switching mode leaves the canvas the size the upload made it",
    ).toEqual([classic.fingerprint.width, classic.fingerprint.height]);
    expectPixelsChanged(classic.fingerprint, reverse.fingerprint, "Classic to Reverse");
  });
});
