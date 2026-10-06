import { expect, test, type Page } from "@playwright/test";
import fs from "node:fs";
import { appUrl, realErrors, trackErrors, FIXTURES } from "../helpers/app";
import { uploadFile } from "../helpers/upload";
import {
  ACCEPT_MIME_LIST,
  PROBE_COLORS,
  PROBE_SIZE,
  boundaryFile,
  compressorProbeAvif,
  metadataProbeTiff,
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
  // PG-36 attached the caption to the trigger, so the name reaches the button
  // that opens the list.
  await page.getByLabel("Background Output").first().click();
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

/**
 * IN-11 §9 — the copy that already claims six formats.
 *
 * `docs/terminology.md`'s open item counts the format sentences in the product:
 * ten advertise three, one advertises six, one advertises seven. The six-format
 * site is `lowres-generator`, whose line is `ACCEPTED_IMAGE_FORMATS` — the
 * validator's own list, restated to the user. `reports/85` proved all six at
 * `/color-palette-extractor`, which advertises three, so the site carrying the
 * widest input claim is *not* the site with the evidence. That gap is what this
 * block closes, at lowres's own surface.
 *
 * The claims here are lowres's own, not the palette's:
 *   1. the picker publishes the same MIME list the sentence is derived from
 *   2. the app decodes the file at this route
 *   3. the degrade pipeline produces a canvas at the source dimensions
 *   4. that canvas is *readable* — `getImageData` does not throw — which is the
 *      claim a MIME list cannot make: an SVG that draws but taints the canvas
 *      would pass 1-3 and break every export here
 *   5. a real export hands over bytes
 *
 * Colour equality is deliberately not asserted: `level 5` with JPEG artifacts
 * and blur on by default rewrites the pixels, so "the four quadrant colours
 * survive" would be a false claim about this tool even when it works.
 */
test.describe("the six-format copy site: lowres-generator", () => {
  const openLowRes = (page: Page) => openRoute(page, "/lowres-generator");

  /** The processed canvas is the second one in the comparison slider. */
  const processedCanvas = (page: Page) => page.locator("canvas").nth(1);

  test("the picker publishes exactly the six-format MIME list", async ({ page }) => {
    await openLowRes(page);
    const accept = await page
      .locator('input[type="file"]')
      .first()
      .getAttribute("accept");
    expect(accept).toBe(ACCEPT_MIME_LIST);
  });

  for (const row of ROWS) {
    test(`${row.label}: decode -> degrade -> readable canvas -> export`, async ({
      page,
    }) => {
      test.setTimeout(180_000);
      const errors = trackErrors(page);
      await openLowRes(page);
      await uploadFile(page, row.file());

      // Claims 2 + 3: the pipeline ran and reported the size it processed.
      await expect(
        page.getByText(`Preview ${row.width} x ${row.height}`),
        `${row.label} degrades at its own dimensions`
      ).toBeVisible({ timeout: 60_000 });

      // Claim 4, and the one that can only be earned here: an opaque pixel
      // exists, so the canvas was painted *and* is not tainted. A SecurityError
      // would make this evaluate reject, which is a red test, not a pass.
      const read = await processedCanvas(page).evaluate((el) => {
        const canvas = el as HTMLCanvasElement;
        const ctx = canvas.getContext("2d");
        if (!ctx) return { error: "no 2d context" };
        const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
        let opaque = 0;
        for (let i = 3; i < data.length; i += 4) {
          if (data[i] === 255) opaque += 1;
        }
        return { width: canvas.width, height: canvas.height, opaque };
      });
      expect(read, `${row.label} processed canvas is readable`).toEqual({
        width: row.width,
        height: row.height,
        opaque: expect.any(Number),
      });
      expect(
        (read as { opaque: number }).opaque,
        `${row.label} painted something onto the export canvas`
      ).toBeGreaterThan(0);

      // Claim 5: the format the card names, through the real download path.
      const [download] = await Promise.all([
        page.waitForEvent("download", { timeout: 60_000 }),
        page.getByRole("button", { name: "PNG", exact: true }).click(),
      ]);
      const exported = await download.path();
      expect(exported, `${row.label} export persisted`).not.toBeNull();
      expect(
        fs.statSync(exported!).size,
        `${row.label} export has bytes`
      ).toBeGreaterThan(0);

      expect(realErrors(errors), `${row.label} ran without app errors`).toEqual([]);
    });
  }
});

/**
 * IN-11 §9 — the copy that already claims seven formats.
 *
 * `metadata-viewer` names TIFF, HEIC and AVIF, which the shared image allow-list
 * rejects: its own `validate` is `file.type.startsWith("image/")` and its `accept`
 * is an extension list (`.tif,.tiff,.heic,.heif,.avif`), because EXIF has to reach
 * containers the app cannot draw. Nothing in the repo had a file of any of those
 * types, so the sentence was a restatement of what the picker offers.
 *
 * What can be earned here, and what cannot:
 *  - TIFF is encodable from constants (`buildProbeTiff`), so the claim gets a real
 *    test — and the test is where the interesting half of it showed up.
 *  - HEIC and AVIF are not. They need an HEVC/AV1 coder, none is committed, and a
 *    hand-built container would only prove that a box written to match a
 *    specification parses. `reports/87` records those two as unmeasured rather
 *    than letting five green rows imply seven proved names.
 *
 * The field counts below are measurements, read off the running app, not
 * expectations about what a format "should" carry. `0 fields` is a pass: the tool
 * accepted the file, parsed it and reported honestly that there is nothing in it.
 * The one row that does *not* fully pass is TIFF's preview, recorded as a finding
 * in the assertion below rather than softened into a green.
 */
test.describe("the seven-name copy site: metadata-viewer", () => {
  type ClaimRow = {
    label: string;
    file: () => ReturnType<typeof probeFixture> | string;
    /** Measured field count for this exact file at this exact surface. */
    fields: number;
    /** Measured preview decode: Chromium draws this container or it does not. */
    decodes: boolean;
    naturalWidth: number;
  };

  const ROWS_META: ClaimRow[] = [
    { label: "JPG", file: () => FIXTURES.gpsImage, fields: 259, decodes: true, naturalWidth: 958 },
    { label: "PNG", file: () => probeFixture("png"), fields: 14, decodes: true, naturalWidth: PROBE_SIZE },
    { label: "WebP", file: () => FIXTURES.sampleOcr, fields: 0, decodes: true, naturalWidth: 1197 },
    { label: "GIF", file: () => probeFixture("gif"), fields: 0, decodes: true, naturalWidth: PROBE_SIZE },
    { label: "TIFF", file: () => metadataProbeTiff(), fields: 24, decodes: false, naturalWidth: 0 },
  ];

  const fieldCount = async (page: Page): Promise<number> => {
    const text = await page.getByText(/\d+ fields/).first().textContent();
    return Number.parseInt(text ?? "-1", 10);
  };

  /**
   * The badge renders from the first keystroke of the parse, so it reads `0 fields`
   * while the extractor is still running — measured on the TIFF row, which settled
   * at 24. Reading once is reading a mid-state; the wait is the tool's own
   * "Extracting metadata with…" line leaving the page, then the number holding.
   */
  async function settledFieldCount(page: Page, expected: number): Promise<number> {
    await expect(page.getByText(/Extracting metadata with/)).toHaveCount(0, {
      timeout: 60_000,
    });
    await expect
      .poll(() => fieldCount(page), {
        message: `metadata settles at ${expected} field(s)`,
        timeout: 60_000,
      })
      .toBe(expected);
    return fieldCount(page);
  }

  test("the picker offers the containers its sentence names, and none of the allow-list's", async ({
    page,
  }) => {
    // Claim 1's filter, and the reason this page is not comparable to the others:
    // its `accept` is an extension list owned by the feature, not the shared MIME
    // string. `metadataFormatting.ts:106`.
    await openRoute(page, "/metadata-viewer");
    const accept = await page
      .locator('input[type="file"]')
      .first()
      .getAttribute("accept");
    expect(accept).toBe(".jpg,.jpeg,.png,.webp,.gif,.tif,.tiff,.heic,.heif,.avif");
    expect(accept, "BMP and SVG are not offered here, whatever the validator would take")
      .not.toContain("bmp");
  });

  for (const row of ROWS_META) {
    test(`${row.label}: parses ${row.fields} field(s), preview ${row.decodes ? "draws" : "does not draw"}`, async ({
      page,
    }) => {
      test.setTimeout(180_000);
      const errors = trackErrors(page);
      await openRoute(page, "/metadata-viewer");
      await uploadFile(page, row.file());

      // Claim 2: the tool read the file and reported a number the user can see.
      expect(
        await settledFieldCount(page, row.fields),
        `${row.label} parses to the measured field count`
      ).toBe(row.fields);

      // Claim 3: the preview is this tool's other half, and it is format-bound.
      const img = await page.locator("main img").first().evaluate((el) => ({
        complete: (el as HTMLImageElement).complete,
        naturalWidth: (el as HTMLImageElement).naturalWidth,
      }));
      expect(img.naturalWidth, `${row.label} preview natural width`).toBe(row.naturalWidth);

      // Claim 4: the artifact the tool exists to produce — or the reason it does
      // not. `MetadataExportCard.tsx:67` locks every export on `hasMetadata`, so a
      // file that genuinely carries nothing leaves the button disabled. That is
      // asserted as state, never by clicking it: a disabled control fires no event
      // (EV-140), which is exactly how this leg first failed — a 60 s download
      // timeout that looked like a broken export and was an honest empty result.
      const jsonButton = page.getByRole("button", { name: "Download JSON" });
      if (row.fields > 0) {
        await expect(jsonButton, `${row.label} export unlocks`).toBeEnabled();
        const [download] = await Promise.all([
          page.waitForEvent("download", { timeout: 60_000 }),
          jsonButton.click(),
        ]);
        const path = await download.path();
        expect(path, `${row.label} JSON export persisted`).not.toBeNull();
        const json = JSON.parse(fs.readFileSync(path!, "utf8")) as Record<string, unknown>;
        expect(
          Object.keys(json).length,
          `${row.label} exports the metadata it found`
        ).toBeGreaterThan(0);
      } else {
        await expect(
          jsonButton,
          `${row.label} has no metadata, so there is nothing to export`
        ).toBeDisabled();
        await expect(
          page.getByText(/activates once the current method returns readable fields/),
          `${row.label} says why the export is locked`
        ).toBeVisible();
      }

      expect(
        realErrors(errors),
        `${row.label} ran without app errors — an undecodable preview is not a crash`
      ).toEqual([]);
    });
  }

  test("TIFF: the metadata is real Make/Model, read from a file the repo wrote", async ({
    page,
  }) => {
    // The single most load-bearing row: `exifr` finding 24 fields in a hand-built
    // container could equally mean "it parsed" or "it found nothing and counted
    // its own defaults". Reading the two tags the fixture actually wrote settles
    // which, and makes the TIFF name in that dropzone sentence a proved one.
    test.setTimeout(180_000);
    await openRoute(page, "/metadata-viewer");
    await uploadFile(page, metadataProbeTiff());
    await expect(page.getByText("24 fields").first()).toBeVisible({ timeout: 45_000 });

    const [download] = await Promise.all([
      page.waitForEvent("download", { timeout: 60_000 }),
      page.getByRole("button", { name: "Download JSON" }).click(),
    ]);
    const path = await download.path();
    const json = JSON.parse(fs.readFileSync(path!, "utf8")) as Record<string, string>;
    expect(json.Make, "the tag the fixture wrote").toBe("CimaGen");
    expect(json.Model, "and its second tag").toBe("probe-tiff");
  });
});

/**
 * EX-01 — the copy that claims seven formats at its own route.
 *
 * `image-compressor` is the third site whose sentence is wider than the trio,
 * and the third the §9 rule applies to: a wide claim is allowed only where the
 * route is driven through this matrix. Its width is exactly one format — AVIF —
 * claimed locally (`compressorFormats.ts`) because the compressor's promise is
 * about *decoding input*, which Chromium does, not about encoding it, which
 * this same Chromium silently refuses by handing back a PNG.
 *
 * The claims here are the compressor's own:
 *   1. the picker publishes the eight-MIME list the sentence is derived from —
 *      the shared six plus `image/avif`, and nothing wider
 *   2. every row decodes at this route (preview `naturalWidth`, i.e. the app's
 *      own `sourceToCanvas` resolved)
 *   3. the search exports through the real download path, and the filename
 *      extension is the *sniffed* one — a PNG input clicked under "JPG" lands
 *      as `.jpg` only if the search actually read `blob.type`
 *   4. AVIF is a measured row, not a named one: the same fixture the node layer
 *      digest-pins, uploaded through the chooser and encoded away under target.
 *
 * Colour equality is not asserted, same reason as lowres: the pipeline rewrites
 * pixels, and AVIF/JPEG/WebP rows are lossy sources besides.
 */
test.describe("the seven-format copy site: image-compressor", () => {
  const openCompressor = (page: Page) => openRoute(page, "/image-compressor");

  /** Written as a literal on purpose, like `ACCEPT_MIME_LIST` above. */
  const COMPRESSOR_ACCEPT =
    "image/jpeg,image/jpg,image/png,image/webp,image/gif,image/bmp,image/svg+xml,image/avif";

  const previewImg = (page: Page) => page.locator("main img").first();

  test("the picker publishes exactly the compressor's eight-MIME list", async ({
    page,
  }) => {
    await openCompressor(page);
    const accept = await page
      .locator('input[type="file"]')
      .first()
      .getAttribute("accept");
    expect(accept).toBe(COMPRESSOR_ACCEPT);

    // The sentence the user reads is the same list, in the shared rendering.
    await expect(
      page.getByText(
        "JPEG, PNG, WebP, GIF, BMP, SVG, AVIF supported (max 20 MB)"
      )
    ).toBeVisible();
  });

  for (const row of ROWS) {
    test(`${row.label}: decode -> search -> sniffed export`, async ({ page }) => {
      test.setTimeout(180_000);
      const errors = trackErrors(page);
      await openCompressor(page);
      await uploadFile(page, row.file());

      await expect(previewImg(page), `${row.label} preview renders`).toBeVisible({
        timeout: 30_000,
      });
      expect(
        await previewImg(page).evaluate((el) => ({
          width: (el as HTMLImageElement).naturalWidth,
          height: (el as HTMLImageElement).naturalHeight,
        })),
        `${row.label} decodes through the app's canvas loader`
      ).toEqual({ width: row.width, height: row.height });

      const [download] = await Promise.all([
        page.waitForEvent("download", { timeout: 60_000 }),
        page.getByRole("button", { name: "JPG", exact: true }).click(),
      ]);
      const path = await download.path();
      expect(path, `${row.label} export persisted`).not.toBeNull();
      expect(fs.statSync(path!).size, `${row.label} export has bytes`).toBeGreaterThan(0);
      // The extension is read off the encoder's actual output, so a silent
      // fallback could not hide behind the button's name.
      expect(
        download.suggestedFilename(),
        `${row.label} export name carries the sniffed type`
      ).toMatch(/^compressed-.+\.jpg$/);

      expect(realErrors(errors), `${row.label} ran without app errors`).toEqual([]);
    });
  }

  test("AVIF: the one wider name is a measured row", async ({ page }) => {
    // The roadmap fact EX-01 rests on — "browsers decode it; the whitelist does
    // not list it" — proved at the surface that makes the claim. This Chromium
    // decodes the embedded ffmpeg/libaom file (`naturalWidth` 22) even though
    // `isValidImage` would reject the same upload at any other picker.
    test.setTimeout(180_000);
    const errors = trackErrors(page);
    await openCompressor(page);
    await uploadFile(page, compressorProbeAvif());

    await expect(previewImg(page), "AVIF preview renders").toBeVisible({
      timeout: 30_000,
    });
    expect(
      await previewImg(page).evaluate((el) => ({
        width: (el as HTMLImageElement).naturalWidth,
        height: (el as HTMLImageElement).naturalHeight,
      })),
      "the app's own loader decoded the AVIF"
    ).toEqual({ width: PROBE_SIZE, height: PROBE_SIZE });

    const [download] = await Promise.all([
      page.waitForEvent("download", { timeout: 60_000 }),
      page.getByRole("button", { name: "JPG", exact: true }).click(),
    ]);
    const path = await download.path();
    expect(path, "AVIF export persisted").not.toBeNull();
    expect(fs.statSync(path!).size, "AVIF export has bytes").toBeGreaterThan(0);
    expect(download.suggestedFilename()).toBe("compressed-probe.jpg");

    expect(realErrors(errors), "AVIF ran without app errors").toEqual([]);
  });

  test("AVIF input rejects at the shared six-format pickers, which is the point", async ({
    page,
  }) => {
    // The negative control, so "wider" is a measurement and not a vibe: the
    // *same bytes* at the palette surface (shared `isValidImage`) are refused.
    // Without this row the compressor block could not distinguish a local
    // widening from a global one that drifted silently.
    test.setTimeout(120_000);
    await openRoute(page, "/color-palette-extractor");
    await uploadFile(page, compressorProbeAvif());
    await expect(
      page.getByText("Please select a valid image file."),
      "the shared validator does not accept AVIF"
    ).toBeVisible({ timeout: 15_000 });
    await expect(preview(page)).toHaveCount(0);
  });
});
