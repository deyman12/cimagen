import { expect, test, type Page } from "@playwright/test";
import { appUrl, realErrors, trackErrors } from "../helpers/app";
import {
  downloadBytes,
  expectPixelsChanged,
  expectRepaintGate,
  fingerprintImage,
  type ArtifactFingerprint,
} from "../helpers/artifact";

/**
 * PG-31 — the per-tool contract for `/paperwriter-creator`.
 *
 * `shared-export-card`, `export-formats` and `reset-defaults` count this route's
 * controls; none has opened the page it hands back. The tool's promise is that
 * your prose comes out as a handwritten sheet, so the two things worth pinning are
 * that the artifact is a real page image and that it follows the words.
 *
 * Measured on the built app (`.scratch/pg31-export-probe.mjs`,
 * `.scratch/pg31-detail5.mjs`): a four-line note exports
 * `handwritten_page_1.png` at 958×1280 (1.65 MB), "Download All" produces its
 * first file under the same name and size at that length, and replacing the text
 * moves the pixels while the page keeps its A4-ish shape.
 *
 * The caption over the writing field is an unattached `<label>` ("Your Text", no
 * `htmlFor`), so the field is reached as the page's only textarea. The sheet is
 * drawn behind the same debounce every creator uses, and it used to stay
 * downloadable while the old pages were still in state — filling without a repaint
 * wait handed back the previous note (PG-35). The gate now carries that claim, so
 * `write` below asserts the export control closing and reopening rather than the
 * pixels moving.
 */

const currentPageButton = (page: Page) =>
  page.getByRole("button", { name: "Current Page", exact: true });

// PG-36 attached the "Your Text" caption, so the field is reachable by name.
const writingField = (page: Page) => page.getByLabel("Your Text", { exact: true });

async function openPaperwriter(page: Page, words: string): Promise<void> {
  await page.goto(appUrl("/paperwriter-creator"), { waitUntil: "domcontentloaded" });
  await expect(
    writingField(page),
    "the writing field is the page's own surface",
  ).toBeVisible({ timeout: 20_000 });
  await writingField(page).fill(words);
  await expect(
    currentPageButton(page),
    "export enables once there is a page written out",
  ).toBeEnabled({ timeout: 30_000 });
}

/** New words over a painted sheet: the export gate closes for the repaint. */
async function write(page: Page, words: string): Promise<void> {
  await expectRepaintGate(
    currentPageButton(page),
    () => writingField(page).fill(words),
    "the new note is written out",
  );
}

async function exportPage(page: Page, name: string): Promise<ArtifactFingerprint> {
  const button = page.getByRole("button", { name, exact: true });
  await expect(button, `${name} still exportable`).toBeEnabled({
    timeout: 30_000,
  });
  const file = await downloadBytes(page, () => button.click(), { extension: "png" });
  return fingerprintImage(page, file.bytes);
}

test.describe("paperwriter-creator: the tool surface", () => {
  test("the words become a handwritten page, and new words become a new page", async ({
    page,
  }) => {
    test.setTimeout(150_000);
    const errors = trackErrors(page);
    await openPaperwriter(
      page,
      "line one\nline two\nline three\nline four",
    );

    const first = await exportPage(page, "Current Page");
    expect(
      [first.width, first.height],
      "a sheet is a sheet whatever is written on it",
    ).toEqual([958, 1280]);

    await write(page, "completely\nother\nwords\nhere\nnow");
    const second = await exportPage(page, "Current Page");
    expect([second.width, second.height], "still one page shape").toEqual([
      958,
      1280,
    ]);
    expectPixelsChanged(first, second, "the first note for the second note");

    expect(realErrors(errors), "no console or network failures").toEqual([]);
  });

  test("download all starts at page one of the same sheet", async ({ page }) => {
    test.setTimeout(150_000);
    const errors = trackErrors(page);
    await openPaperwriter(
      page,
      "one\n\ntwo\n\nthree\n\nfour\n\nfive\n\nsix\n\nseven\n\neight",
    );

    const single = await downloadBytes(
      page,
      () => currentPageButton(page).click(),
      { extension: "png" },
    );
    expect(single.name, "the page export names its own number").toBe(
      "handwritten_page_1.png",
    );
    const singleFingerprint = await fingerprintImage(page, single.bytes);

    const all = await downloadBytes(
      page,
      () => page.getByRole("button", { name: "Download All", exact: true }).click(),
      { extension: "png" },
    );
    expect(
      all.name,
      "the bundle opens on the page the single export just drew",
    ).toBe(single.name);
    const allFingerprint = await fingerprintImage(page, all.bytes);
    expect(
      [allFingerprint.width, allFingerprint.height],
      "and at the same size",
    ).toEqual([singleFingerprint.width, singleFingerprint.height]);

    expect(realErrors(errors)).toEqual([]);
  });
});
