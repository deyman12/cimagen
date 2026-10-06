import { expect, test, type Page } from "@playwright/test";
import fs from "node:fs";
import { appUrl, FIXTURES, realErrors, trackErrors } from "../helpers/app";

// C1 functional layer, PDF slice. A downloaded `.pdf` is proven to BE the
// document the UI promised: the assertions parse the jsPDF byte stream
// (`/Count`, `/MediaBox`, image XObject `/Width`+`/Height`, the content-stream
// placement matrix, trailer) rather than the file extension. The shipped
// artifact is ONE combined PDF with one page per queued image, so page-count
// integrity across that merge is the load-bearing claim.
//
// The numeric constants are the PDF unit contract (mm → pt = ×72/25.4):
// A4 = 210×297 mm, Letter = 215.9×279.4 mm — taken from the format, not from
// the implementation.

const MM_TO_PT = 72 / 25.4;

type Box = { width: number; height: number };
type Placement = Box & { x: number; y: number };

type PdfFacts = {
  header: string;
  hasTrailer: boolean;
  pageCount: number | null;
  mediaBoxes: Box[];
  imageCount: number;
  imageDims: Box[];
  placements: Placement[];
  producer: string | null;
};

function pdfFacts(buf: Buffer): PdfFacts {
  // latin1: PDF structure is ASCII and the binary streams must not be decoded.
  const text = buf.toString("latin1");
  const boxes = (re: RegExp): Box[] =>
    [...text.matchAll(re)].map((m) => ({
      width: Number(m[1]),
      height: Number(m[2]),
    }));

  return {
    header: text.slice(0, 5),
    hasTrailer: text.trimEnd().endsWith("%%EOF"),
    pageCount: /\/Count\s+(\d+)/.exec(text)?.[1]
      ? Number(/\/Count\s+(\d+)/.exec(text)![1])
      : null,
    mediaBoxes: boxes(/\/MediaBox\s*\[\s*0\s+0\s+([\d.]+)\s+([\d.]+)\s*\]/g),
    imageCount: (text.match(/\/Subtype\s*\/Image/g) ?? []).length,
    imageDims: boxes(/\/Width\s+(\d+)[\s\S]{0,60}?\/Height\s+(\d+)/g),
    placements: [
      ...text.matchAll(/([-\d.]+) 0 0 ([-\d.]+) ([-\d.]+) ([-\d.]+) cm/g),
    ].map((m) => ({
      width: Number(m[1]),
      height: Number(m[2]),
      x: Number(m[3]),
      y: Number(m[4]),
    })),
    producer: /\/Producer\s*\(([^)]*)\)/.exec(text)?.[1] ?? null,
  };
}

/** Read a PDF export through the tool's own button, before its URL is revoked. */
async function exportPdf(page: Page): Promise<{ name: string; facts: PdfFacts }> {
  const button = page.getByRole("button", { name: /Download PDF/ });
  await expect(button).toBeEnabled({ timeout: 30_000 });

  const downloadEvent = page.waitForEvent("download", { timeout: 60_000 });
  await button.click();
  const download = await downloadEvent;
  const filePath = await download.path();
  expect(filePath, "download persisted to disk").not.toBeNull();

  const buf = fs.readFileSync(filePath!);
  expect(buf.length, "PDF is not empty").toBeGreaterThan(0);
  return { name: download.suggestedFilename(), facts: pdfFacts(buf) };
}

async function openPdfTool(page: Page, files: string[]): Promise<string[]> {
  const errors = trackErrors(page);
  await page.goto(appUrl("/pdf-converter"));

  // The empty state is a dropzone, so the hidden multi-input is what a click
  // on it opens for the user.
  const input = page.locator('input[type="file"]').first();
  await expect(input).toBeAttached();
  await input.setInputFiles(files);
  await expect(page.getByRole("button", { name: /Download PDF/ })).toBeEnabled({
    timeout: 30_000,
  });
  return errors;
}

/** Open the `CreatorSelect` whose visible caption is `labelText`, then pick an option. */
async function selectSetting(
  page: Page,
  labelText: string,
  optionLabel: string,
): Promise<void> {
  // `CreatorSelect` is a button + listbox, not a native <select>, so the
  // popover has to open before an option is clickable. PG-36 attached the
  // caption to the trigger (`aria-labelledby` = caption + value), so the name
  // reaches it — option buttons live in the always-mounted listbox and are
  // pointer-events-none while it is closed.
  await page.getByLabel(labelText).first().click();
  await page
    .getByRole("listbox")
    .getByRole("button", { name: new RegExp(`^${optionLabel}`) })
    .click();
}

test.describe("pdf converter — exported PDF structure", () => {
  test("two queued images become a two-page PDF in queue order", async ({
    page,
  }) => {
    const errors = await openPdfTool(page, [
      FIXTURES.textImage,
      FIXTURES.smallImage,
    ]);
    await expect(page.getByText("2 pages ready")).toBeVisible();

    const { name, facts } = await exportPdf(page);
    expect(facts.header, "PDF header").toBe("%PDF-");
    expect(facts.hasTrailer, "%%EOF trailer — a complete document").toBe(true);
    expect(facts.producer, "written by the bundled jsPDF").toMatch(/jsPDF/);
    expect(name, "blank filename falls back to images_<timestamp>.pdf").toMatch(
      /^images_\d+\.pdf$/,
    );

    // Page-count integrity: the merge must not drop or duplicate a page.
    expect(facts.pageCount, "/Count in the page tree").toBe(2);
    expect(facts.mediaBoxes, "one MediaBox per page").toHaveLength(2);
    expect(facts.imageCount, "one embedded image per page").toBe(2);

    // Order follows the queue, and each raster keeps its source pixel size.
    expect(facts.imageDims.map((d) => `${d.width}x${d.height}`)).toEqual([
      "840x566",
      "128x128",
    ]);
    expect(realErrors(errors)).toEqual([]);
  });

  test("page size and orientation reach the MediaBox", async ({ page }) => {
    const errors = await openPdfTool(page, [FIXTURES.smallImage]);

    const a4 = await exportPdf(page);
    expect(a4.facts.mediaBoxes[0]!.width).toBeCloseTo(210 * MM_TO_PT, 1);
    expect(a4.facts.mediaBoxes[0]!.height).toBeCloseTo(297 * MM_TO_PT, 1);

    await selectSetting(page, "Page Size", "Letter");
    const portrait = await exportPdf(page);
    expect(portrait.facts.mediaBoxes[0]!.width).toBeCloseTo(215.9 * MM_TO_PT, 1);
    expect(portrait.facts.mediaBoxes[0]!.height).toBeCloseTo(279.4 * MM_TO_PT, 1);

    await page.getByRole("button", { name: "Landscape", exact: true }).click();
    const landscape = await exportPdf(page);
    expect(
      landscape.facts.mediaBoxes[0]!.width,
      "landscape swaps the edges",
    ).toBeCloseTo(279.4 * MM_TO_PT, 1);
    expect(landscape.facts.mediaBoxes[0]!.height).toBeCloseTo(215.9 * MM_TO_PT, 1);
    // The layout has to use the oriented page as well as the MediaBox: a square
    // raster contained on Letter-landscape is height-bound (it fills the
    // content box vertically) and is centred horizontally inside it.
    const landscapeBox = landscape.facts.placements[0]!;
    const landscapePage = landscape.facts.mediaBoxes[0]!;
    expect(
      landscapeBox.height,
      "contain scales against the rotated page's short edge",
    ).toBeCloseTo((215.9 - 20) * MM_TO_PT, 1);
    expect(
      landscapeBox.x,
      "the raster is centred in the rotated page",
    ).toBeCloseTo((landscapePage.width - landscapeBox.width) / 2, 1);
    expect(landscape.facts.pageCount, "settings do not add pages").toBe(1);
    expect(realErrors(errors)).toEqual([]);
  });

  test("rotating a page swaps the embedded raster dimensions", async ({
    page,
  }) => {
    const errors = await openPdfTool(page, [FIXTURES.textImage]);

    const before = await exportPdf(page);
    expect(before.facts.imageDims).toEqual([{ width: 840, height: 566 }]);

    await page.getByTitle("Rotate 90 degrees").first().click();
    await expect(page.getByText("Page 1 - 90 deg rotation")).toBeVisible();

    const after = await exportPdf(page);
    expect(
      after.facts.imageDims.map((d) => `${d.width}x${d.height}`),
      "rotation is baked into the raster, not just the queue label",
    ).toEqual(["566x840"]);
    expect(after.facts.pageCount).toBe(1);
    expect(realErrors(errors)).toEqual([]);
  });

  test("margin and removal change the exported page, not only the UI", async ({
    page,
  }) => {
    const errors = await openPdfTool(page, [FIXTURES.smallImage]);

    const inset = await exportPdf(page);
    expect(inset.facts.placements, "one placement per page").toHaveLength(1);
    // Default margin is 10 mm, so the placed box starts one margin from the edge.
    expect(inset.facts.placements[0]!.x).toBeCloseTo(10 * MM_TO_PT, 1);

    await page.locator('input[type="range"]').fill("0");
    await expect(page.getByText("0 mm")).toBeVisible();
    const flush = await exportPdf(page);
    expect(flush.facts.placements[0]!.x).toBeCloseTo(0, 1);
    expect(
      flush.facts.placements[0]!.width,
      "a zero margin lets the raster grow",
    ).toBeGreaterThan(inset.facts.placements[0]!.width);

    await page.getByTitle("Remove page").first().click();
    await expect(page.getByText("Click to upload or drag and drop")).toBeVisible();
    await expect(
      page.getByRole("button", { name: /Download PDF/ }),
    ).toBeDisabled();
    expect(realErrors(errors)).toEqual([]);
  });

  test("layout mode changes the placed box", async ({ page }) => {
    const errors = await openPdfTool(page, [FIXTURES.textImage]);

    await selectSetting(page, "Layout", "Cover");
    const cover = await exportPdf(page);
    await selectSetting(page, "Layout", "Contain");
    const contain = await exportPdf(page);

    expect(
      cover.facts.placements[0]!.width,
      "cover fills the page more aggressively than contain",
    ).toBeGreaterThan(contain.facts.placements[0]!.width);
    expect(cover.facts.pageCount).toBe(1);
    expect(realErrors(errors)).toEqual([]);
  });

  test("filename contract and invalid-file rejection", async ({ page }) => {
    const errors = await openPdfTool(page, [FIXTURES.smallImage]);

    // PG-36 attached the "Filename" caption, so the field is reached by name
    // rather than by the example it shows.
    await page.getByLabel("Filename", { exact: true }).fill("report");
    expect((await exportPdf(page)).name).toBe("report.pdf");

    await page.getByLabel("Filename", { exact: true }).fill("report.pdf");
    expect((await exportPdf(page)).name, "no double extension").toBe("report.pdf");

    await page.getByLabel("Filename", { exact: true }).fill("   ");
    expect((await exportPdf(page)).name).toMatch(/^images_\d+\.pdf$/);

    // A rejected file shows the banner, never enters the queue, and leaves the
    // tool working.
    await page
      .locator('input[type="file"]')
      .first()
      .setInputFiles(FIXTURES.invalidText);
    await expect(page.getByText("Invalid image format")).toBeVisible();
    await expect(page.getByText("1 page ready")).toBeVisible();
    expect((await exportPdf(page)).facts.pageCount).toBe(1);
    expect(realErrors(errors)).toEqual([]);
  });
});
