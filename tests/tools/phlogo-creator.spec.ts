import { expect, test, type Locator, type Page } from "@playwright/test";
import { appUrl, realErrors, trackErrors } from "../helpers/app";
import {
  downloadBytes,
  expectPixelsChanged,
  expectRepaintGate,
  fingerprintImage,
} from "../helpers/artifact";

/**
 * PG-31 — the per-tool contract for `/phlogo-creator`.
 *
 * The route is a specimen in `shared-export-card`, `export-formats` and
 * `per-format-export-flag`, and in every one of them the camera is on the buttons.
 * This tool has two words — one white, one in the orange box — and nothing pinned
 * that either of them reaches the file, or that the canvas is measured from them.
 *
 * Measured on the built app (`.scratch/pg31-export-probe.mjs`,
 * `.scratch/pg31-detail4.mjs`): "LEFT"/"RIGHT" export
 * `phlogo_LEFT_RIGHT.png` at 761×600; replacing the left word with "ZZZZ" exports
 * `phlogo_ZZZZ_RIGHT.png` at 776×600 — the logo grows with its own lettering — and
 * the pixels differ. Both fields are text inputs under the captions
 * "Left Text (White)" and "Right Text (Orange Box)"; PG-36 attached them, so the
 * spec names each field instead of taking them in layout order.
 *
 * The name is written from state at click time. Before PG-35 the canvas was still
 * behind its debounce while the button was clickable, so the first run's second
 * export came back 761 wide carrying the first export's checksum — `phlogo_ZZZZ_RIGHT.png`
 * holding the `LEFT` composition. The gate now covers the paint, and `reword` below
 * is where that is asserted.
 */

const pngButton = (page: Page) =>
  page.getByRole("button", { name: "PNG", exact: true });

// PG-36 attached the card's two captions, so each word field is reachable by its
// own name — which also means a spec can no longer pass by filling the wrong one.
// The captions are the full on-screen strings, colour qualifier included.
const wordFields = (page: Page): [Locator, Locator] => [
  page.getByLabel("Left Text (White)", { exact: true }),
  page.getByLabel("Right Text (Orange Box)", { exact: true }),
];

async function openPhlogo(page: Page, left: string, right: string): Promise<void> {
  await page.goto(appUrl("/phlogo-creator"), { waitUntil: "domcontentloaded" });
  const [leftField, rightField] = wordFields(page);
  await expect(leftField, "the card offers a left word field").toBeVisible({
    timeout: 20_000,
  });
  await leftField.fill(left);
  await rightField.fill(right);
  await expect(
    pngButton(page),
    "export enables once the logo is painted",
  ).toBeEnabled({ timeout: 30_000 });
}

/** A new word over a painted logo: the export gate closes for the repaint. */
async function reword(page: Page, side: 0 | 1, words: string): Promise<void> {
  await expectRepaintGate(
    pngButton(page),
    () => wordFields(page)[side].fill(words),
    `the ${side === 0 ? "left" : "right"} word paints`,
  );
}

async function exportLogo(page: Page) {
  const file = await downloadBytes(page, () => pngButton(page).click(), {
    extension: "png",
  });
  return { name: file.name, fingerprint: await fingerprintImage(page, file.bytes) };
}

test.describe("phlogo-creator: the tool surface", () => {
  test("the left word is in the name, the canvas and the pixels", async ({
    page,
  }) => {
    test.setTimeout(150_000);
    const errors = trackErrors(page);
    await openPhlogo(page, "LEFT", "RIGHT");

    const first = await exportLogo(page);
    expect(first.name, "the file is named after both words").toBe(
      "phlogo_LEFT_RIGHT.png",
    );
    expect(first.fingerprint.width, "the default composition").toBe(761);
    expect(first.fingerprint.height, "the plate is 761 wide by 600 tall").toBe(600);

    await reword(page, 0, "ZZZZ");
    const second = await exportLogo(page);
    expect(second.name, "a new left word renames the artifact").toBe(
      "phlogo_ZZZZ_RIGHT.png",
    );
    expect(
      second.fingerprint.width,
      "and a different width, because the canvas is measured from the lettering",
    ).toBe(776);
    expect(second.fingerprint.height, "the plate height does not move").toBe(600);
    expectPixelsChanged(
      first.fingerprint,
      second.fingerprint,
      "LEFT to ZZZZ",
    );

    expect(realErrors(errors), "no console or network failures").toEqual([]);
  });

  test("the right word is its own control, not a copy of the left", async ({
    page,
  }) => {
    test.setTimeout(150_000);
    const errors = trackErrors(page);
    await openPhlogo(page, "ALPHA", "BETA");

    const before = await exportLogo(page);
    expect(before.name, "both words are written into the name").toContain("BETA");

    await reword(page, 1, "GAMMA");
    const after = await exportLogo(page);
    expect(after.name, "the right field renames the artifact on its own").toContain(
      "GAMMA",
    );
    expect(after.name, "and the left field's word survives the change").toContain(
      "ALPHA",
    );
    expect(
      after.fingerprint.height,
      "changing a word is not a resize of the plate",
    ).toBe(before.fingerprint.height);
    expectPixelsChanged(
      before.fingerprint,
      after.fingerprint,
      "right word BETA to GAMMA",
    );

    expect(realErrors(errors)).toEqual([]);
  });
});
