import { expect, test, type Page } from "@playwright/test";
import fs from "node:fs";
import { appUrl, realErrors, trackErrors, FIXTURES } from "../helpers/app";
import { uploadFile } from "../helpers/upload";
import {
  ACCEPT_MIME_LIST,
  PROBE_COLORS,
  PROBE_SIZE,
  boundaryFile,
  nonImageFile,
  oversizedFile,
  probeFixture,
} from "../fixtures/imageFormatFixtures";

// IN-03 item 2b, evidence layer: what the six formats the validator names are
// actually *worth* at a real upload surface.
//
// The unit layer can prove a MIME string is in an allow-list. It cannot prove
// the product supports the format, and those are not the same claim — so every
// row here is one format through the five things a user would notice:
//
//   1. the real file chooser accepts it (a trigger click, not `setInputFiles`)
//   2. the app's decoder produces an image (`naturalWidth`, i.e. `loadImageElement`
//      resolved rather than hitting its `onerror`)
//   3. the preview renders
//   4. processing completes (the palette worker returns colours)
//   5. the tool exports an artifact whose bytes we can read back
//
// The surface is `/color-palette-extractor`: it has one picker, a visible
// preview, a worker stage and two exports, so all five claims live on one page
// and a partial support shows up as a specific missing claim instead of a
// vague green test.
//
// A format that failed any claim would get its own comment saying so. Nothing
// here is padded to fill the grid: all six rows pass, which is the finding.

/** The 2×2 quadrant picture, read back out of the palette worker. */
const PROBE_PALETTE = [
  PROBE_COLORS[0],
  PROBE_COLORS[1],
  PROBE_COLORS[2],
  PROBE_COLORS[3],
  PROBE_COLORS[1],
  PROBE_COLORS[0],
  PROBE_COLORS[3],
  PROBE_COLORS[2],
] as const;

type FormatRow = {
  /** The name `ACCEPTED_IMAGE_FORMATS` gives this format to a user. */
  label: string;
  file: () => { name: string; mimeType: string; buffer: Uint8Array } | string;
  /** Measured through the app's own decoder — not the fixture's own constants. */
  width: number;
  height: number;
  /**
   * Whether the exported palette is the fixture's four colours. False for the
   * committed sample assets, whose real pixel content we do not re-derive here.
   */
  exactPalette: boolean;
};

const ROWS: FormatRow[] = [
  { label: "PNG", file: () => probeFixture("png"), width: PROBE_SIZE, height: PROBE_SIZE, exactPalette: true },
  { label: "GIF", file: () => probeFixture("gif"), width: PROBE_SIZE, height: PROBE_SIZE, exactPalette: true },
  { label: "BMP", file: () => probeFixture("bmp"), width: PROBE_SIZE, height: PROBE_SIZE, exactPalette: true },
  { label: "SVG", file: () => probeFixture("svg"), width: PROBE_SIZE, height: PROBE_SIZE, exactPalette: true },
  { label: "JPEG", file: () => FIXTURES.gpsImage, width: 958, height: 1280, exactPalette: false },
  { label: "WebP", file: () => FIXTURES.sampleOcr, width: 1197, height: 778, exactPalette: false },
];

/** The lazy route chunk has to land before a DOM reading means anything. */
async function openRoute(page: Page, path: string): Promise<void> {
  await page.goto(appUrl(path), { waitUntil: "domcontentloaded" });
  await expect
    .poll(() => page.locator("main").evaluate((el) => el.textContent?.trim().length ?? 0), {
      message: `${path} rendered`,
      timeout: 20_000,
    })
    .toBeGreaterThan(40);
}

const openPalette = (page: Page) => openRoute(page, "/color-palette-extractor");

const preview = (page: Page) => page.locator('img[alt="Palette source"]');
/**
 * Swatch labels only. The overlay at `PaletteImageOverlay.tsx:54` also prints a
 * hex ("#e63946 highlighted in image"), so an unanchored match counts UI chrome
 * as palette output.
 */
const hexLines = (page: Page) => page.getByText(/^#[0-9a-f]{6}$/i);

test.describe("per-format product support", () => {
  test("the picker publishes exactly the six-format MIME list", async ({ page }) => {
    // Claim 1's filter. `setInputFiles` bypasses `accept`, so the only way to
    // measure what the OS dialog would have offered is the attribute itself.
    await openPalette(page);
    const accept = await page
      .locator('input[type="file"]')
      .first()
      .getAttribute("accept");
    expect(accept).toBe(ACCEPT_MIME_LIST);
  });

  for (const row of ROWS) {
    test(`${row.label}: chooser -> decode -> preview -> process -> export`, async ({
      page,
    }) => {
      test.setTimeout(120_000);
      const errors = trackErrors(page);
      await openPalette(page);

      // Claim 1, through the chooser event the trigger button opens.
      await uploadFile(page, row.file());

      // Claims 2 + 3: the app's `new Image()` resolved and the preview is shown.
      const shown = preview(page);
      await expect(shown, `${row.label} preview renders`).toBeVisible({
        timeout: 30_000,
      });
      expect(
        await shown.evaluate((el) => ({
          width: (el as HTMLImageElement).naturalWidth,
          height: (el as HTMLImageElement).naturalHeight,
          complete: (el as HTMLImageElement).complete,
        })),
        `${row.label} decodes through the app's image loader`
      ).toEqual({ width: row.width, height: row.height, complete: true });

      // Claim 4: the worker came back with colours.
      await expect(hexLines(page).first(), `${row.label} palette produced`).toBeVisible({
        timeout: 30_000,
      });
      const onScreen = await hexLines(page).allTextContents();
      if (row.exactPalette) {
        expect(onScreen.slice(0, 8), `${row.label} colours survive decode`).toEqual([
          ...PROBE_PALETTE,
        ]);
      }

      // Claim 5: an artifact the browser actually hands over, read from disk.
      const [download] = await Promise.all([
        page.waitForEvent("download", { timeout: 30_000 }),
        page.getByRole("button", { name: "Download TXT" }).click(),
      ]);
      const path = await download.path();
      expect(path, `${row.label} export persisted`).not.toBeNull();
      const text = fs.readFileSync(path!, "utf8");
      const exported = text.trim().split(/\r?\n/);
      if (row.exactPalette) {
        expect(exported, `${row.label} export is the palette`).toEqual([...PROBE_PALETTE]);
      } else {
        expect(exported.length, `${row.label} export is non-empty`).toBeGreaterThan(0);
        for (const line of exported) {
          expect(line, `${row.label} export line`).toMatch(/^#[0-9a-f]{6}$/i);
        }
      }

      expect(realErrors(errors), `${row.label} ran without app errors`).toEqual([]);
    });
  }
});

test.describe("the size bound is a size rule, not a decode rule", () => {
  test("exactly 20 MiB is accepted", async ({ page }) => {
    test.setTimeout(240_000);
    const errors = trackErrors(page);
    await openPalette(page);
    await uploadFile(page, boundaryFile());

    // `isValidSize` is `<=`, so the cap itself is inside the contract. The file
    // is the probe PNG plus inert trailing bytes, so it still decodes to 22×22.
    await expect(preview(page)).toBeVisible({ timeout: 60_000 });
    expect(
      await preview(page).evaluate((el) => (el as HTMLImageElement).naturalWidth)
    ).toBe(PROBE_SIZE);
    await expect(hexLines(page).first()).toBeVisible({ timeout: 60_000 });
    expect(realErrors(errors)).toEqual([]);
  });

  test("20 MiB + 1 byte is rejected by size, with no palette", async ({ page }) => {
    test.setTimeout(240_000);
    await openPalette(page);
    await uploadFile(page, oversizedFile());

    await expect(
      page.getByText("Image is too large. Please use an image under 20 MB."),
      "the shared size sentence"
    ).toBeVisible({ timeout: 60_000 });
    await expect(preview(page)).toHaveCount(0);
    await expect(hexLines(page)).toHaveCount(0);
  });
});

test.describe("a file that claims to be an image but is not", () => {
  test("text bytes as image/png pass validation, fail decode, and say so", async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await openPalette(page);
    await uploadFile(page, nonImageFile("image/png", "fake.png"));

    // `isValidImage()` checks MIME and extension only, so this file gets as far
    // as the loader. The failure a user sees is the decode one, and it is
    // inline rather than silent.
    expect(
      await preview(page)
        .evaluate((el) => (el as HTMLImageElement).naturalWidth)
        .catch(() => "no-img"),
      "the browser refuses to decode it"
    ).toBe(0);
    await expect(
      page.getByText(/unable to load image source/i),
      "the loader's own error reaches the page"
    ).toBeVisible({ timeout: 15_000 });
    await expect(hexLines(page)).toHaveCount(0);
  });
});

/**
 * IN-03 item 2b — the two picker clones, now on the shared contract.
 *
 * These six assertions used to be a frozen pre-state: they recorded that the
 * replacement-background input took a 20 MB + 1 byte file and that the watermark
 * layer input took a text file, while the pickers *beside them* on the same page
 * rejected both. That pairing was the point — it ruled out the boring explanation
 * ("the file never reached that input") and it is kept, as the control halves.
 *
 * `reports/85 §6` measured the delta, `§7` ruled it class A (the clone's extra
 * acceptance was a missing check, not a different product), and the fold deletes
 * the hand-rolled paths. So the two "accepts" rows and the "becomes a layer" row
 * are inverted rather than deleted: the same file, the same input, the opposite
 * outcome. A control on the same page still accompanies each one, because what
 * these now prove is that rejection is per-picker-consistent, not global.
 *
 * Two rows are new. The replacement input's own sentence survives the fold as a
 * prop, and `reports/85 §7` left that row unmeasured — this settles it. And the
 * watermark layer input never reset its element, which is the third behaviour the
 * fold inherits; that claim is about `input.value`, so it is read off the DOM
 * rather than inferred from source.
 */

/**
 * `CreatorSelect` is a button + always-mounted listbox, not a native select.
 *
 * Call this on a static page. The listbox is mounted while closed
 * (`opacity-0 pointer-events-none`, `CreatorSelect.tsx:98`), so its options have
 * a layout box that overlaps whatever follows the trigger — and a click that
 * does not land on an *open* panel hits the element underneath instead. Uploading
 * the main image first starts the segmentation worker, whose result inserts a
 * summary grid into this same panel; one run under a loaded machine spent 232 s
 * retrying exactly that and never reached the option. Picking the mode before the
 * upload keeps the panel still while the dropdown is open, which is both the
 * cheaper fix and the honest one — the assertion below still proves the mode took.
 */
async function chooseReplacementBackgroundMode(page: Page): Promise<void> {
  await page
    .locator('div.relative:has(> label:text-is("Background Output")) > button')
    .first()
    .click();
  await page
    .getByRole("listbox")
    .getByRole("button", { name: /^Replace with image/ })
    .click();
  await expect(
    page.getByRole("button", { name: /Upload replacement background/ })
  ).toBeVisible({ timeout: 15_000 });
}

/** The watermark controls only exist once a base image is loaded. */
async function openWatermarkWithBase(page: Page): Promise<void> {
  await openRoute(page, "/watermark-tool");
  await uploadFile(page, probeFixture("png"), { inputName: "base-images" });
}

const layerRows = (page: Page) =>
  page.getByRole("button", { name: "Image watermark", exact: true });

/** The layer picker is the page's only nameless input. */
const LAYER_INPUT = 'input[type="file"]:not([name])';

/**
 * The state the shared hook's reset leaves behind. `useImageFileInput.ts:85`
 * clears `event.target.value` after every selection; a file input that holds its
 * last selection fires no `change` when the OS dialog is given it again.
 */
async function inputState(page: Page, selector: string): Promise<{ value: string; files: number }> {
  return page.locator(selector).first().evaluate((el) => {
    const input = el as HTMLInputElement;
    return { value: input.value, files: input.files?.length ?? -1 };
  });
}

const TOO_LARGE = "Image is too large. Please use an image under 20 MB.";
const NOT_IMAGE = "Please select a valid image file.";

/**
 * The same legal probe image under a name no other picker on the page can
 * produce, so "the panel shows `replacement.png`" identifies *which* input took
 * the file instead of merely proving some input did.
 */
function replacementImage() {
  const probe = probeFixture("png");
  return { ...probe, name: "replacement.png" };
}

test.describe("picker clones: post-fold contract", () => {
  test("background-remover: the main picker rejects an oversized file", async ({
    page,
  }) => {
    test.setTimeout(240_000);
    await openRoute(page, "/background-remover");
    await uploadFile(page, oversizedFile(), { inputIndex: 0 });
    await expect(page.getByText(TOO_LARGE)).toBeVisible({ timeout: 60_000 });
  });

  test("background-remover: the replacement input now rejects it too", async ({
    page,
  }) => {
    // Pre-fold this showed `oversized.png` as the chosen background and no error
    // at all. The clone skipped `isValidSize`; the shared hook does not.
    test.setTimeout(240_000);
    await openRoute(page, "/background-remover");
    await chooseReplacementBackgroundMode(page);
    await uploadFile(page, probeFixture("png"), { inputIndex: 0 });

    // Routing proof before the claim. These two tests first drove the labelled
    // trigger, and a mutation that raised *only* the replacement picker's
    // `maxSizeMB` stayed green: the trigger opened no chooser, the helper fell
    // back to `input[type=file]` `.first()` — the **main** picker — and the
    // message the assertions read was its neighbour's. `inputIndex` names the
    // exact input, and accepting a legal file under a name this page cannot
    // otherwise produce is what makes "the panel answered" un-fakeable.
    await uploadFile(page, replacementImage(), { inputIndex: 1 });
    await expect(
      page.getByText("replacement.png"),
      "the input this test drives is the replacement picker",
    ).toBeVisible({ timeout: 15_000 });

    await uploadFile(page, oversizedFile(), { inputIndex: 1 });
    await expect(
      page.getByText(TOO_LARGE),
      "the size bound the neighbouring picker already enforced",
    ).toBeVisible({ timeout: 60_000 });
    await expect(
      page.getByText("oversized.png"),
      "a rejected file does not become the background",
    ).toHaveCount(0);
    await expect(
      page.getByText("replacement.png"),
      "and the rejection leaves the accepted background on screen",
    ).toBeVisible();
  });

  test("background-remover: the replacement keeps its own sentence for a non-image", async ({
    page,
  }) => {
    // `reports/85 §7` could not measure this row (the probe's text/plain leg was
    // unreliable) and the fold had to prove the deliberate local decision
    // survived as a prop rather than being flattened to the default.
    test.setTimeout(120_000);
    await openRoute(page, "/background-remover");
    await chooseReplacementBackgroundMode(page);
    await uploadFile(page, probeFixture("png"), { inputIndex: 0 });
    await uploadFile(page, replacementImage(), { inputIndex: 1 });
    await expect(
      page.getByText("replacement.png"),
      "same routing proof as the size leg",
    ).toBeVisible({ timeout: 15_000 });

    await uploadFile(page, nonImageFile("text/plain", "notes.txt"), {
      inputIndex: 1,
    });
    await expect(
      page.getByText(
        "Please select a valid image file for the replacement background."
      ),
      "the feature sentence is still the one the user reads",
    ).toBeVisible({ timeout: 15_000 });
    await expect(
      page.getByText(NOT_IMAGE),
      "and it is not the shared default",
    ).toHaveCount(0);
    await expect(
      page.getByText("replacement.png"),
      "and the rejected file did not take the accepted one's place",
    ).toBeVisible();
  });

  test("watermark: the base picker rejects an oversized file", async ({ page }) => {
    test.setTimeout(240_000);
    await openRoute(page, "/watermark-tool");
    await uploadFile(page, oversizedFile(), { inputName: "base-images" });
    await expect(page.getByText(TOO_LARGE)).toBeVisible({ timeout: 60_000 });
  });

  test("watermark: the layer input now rejects it too", async ({ page }) => {
    // Pre-fold: 20 MB + 1 byte became a watermark layer in silence.
    test.setTimeout(240_000);
    await openWatermarkWithBase(page);
    await expect(layerRows(page)).toHaveCount(0);

    await uploadFile(page, oversizedFile(), { inputSelector: LAYER_INPUT });
    await expect(
      page.getByText(TOO_LARGE),
      "the layer picker shares the base queue's bound"
    ).toBeVisible({ timeout: 60_000 });
    await expect(layerRows(page)).toHaveCount(0);
  });

  test("watermark: the base picker rejects a text file", async ({ page }) => {
    test.setTimeout(120_000);
    await openRoute(page, "/watermark-tool");
    await uploadFile(page, nonImageFile("text/plain", "notes.txt"), {
      inputName: "base-images",
    });
    await expect(page.getByText(NOT_IMAGE)).toBeVisible({ timeout: 15_000 });
  });

  test("watermark: the layer input now rejects that same text file", async ({
    page,
  }) => {
    // Pre-fold this ran no MIME check and no size check at all: `useWatermarkEditor`
    // validated `handleBaseImages`, not the layer path, so the text file became a
    // layer whose image never rendered. `validate` is the hook's default now.
    test.setTimeout(120_000);
    await openWatermarkWithBase(page);
    await expect(layerRows(page)).toHaveCount(0);

    await uploadFile(page, nonImageFile("text/plain", "notes.txt"), {
      inputSelector: LAYER_INPUT,
    });
    await expect(
      page.getByText(NOT_IMAGE),
      "the shared sentence, because this picker invented none"
    ).toBeVisible({ timeout: 15_000 });
    await expect(layerRows(page), "and no layer is created").toHaveCount(0);
  });

  test("watermark: the layer input is left empty after a pick", async ({ page }) => {
    // The clone's `onChange` passed the file straight to a `FileReader` and never
    // reset the element, so re-picking the same watermark was a silent no-op.
    // The hook owns that reset for every other picker in the product.
    test.setTimeout(120_000);
    await openWatermarkWithBase(page);
    await uploadFile(page, probeFixture("png"), { inputSelector: LAYER_INPUT });
    await expect(layerRows(page)).toHaveCount(1, { timeout: 15_000 });

    expect(
      await inputState(page, LAYER_INPUT),
      "the element holds nothing, which is what makes an unchanged re-pick fire"
    ).toEqual({ value: "", files: 0 });
  });
});
