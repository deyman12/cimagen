import { expect, test, type Page } from "@playwright/test";
import fs from "node:fs";
import JSZip from "jszip";
import { appUrl, realErrors, trackErrors, FIXTURES } from "../helpers/app";
import { expectDownload } from "../helpers/downloads";

/**
 * EX-08 — the per-tool contract for `/image-resizer`, observed at its own
 * surface. `format-matrix.spec.ts` proves the input formats decode; the unit
 * suite (`resize-batch.test.ts`, `resize-math.test.ts`) proves the arithmetic.
 * What only a browser can prove is the product: that a queued batch prints each
 * file's *own* numbers, that the ZIP the user downloads really contains files of
 * the sizes the rows promised, and that a row the measured bound refuses is
 * refused out loud instead of silently missing from the archive.
 */

async function openResizer(page: Page): Promise<void> {
  await page.goto(appUrl("/image-resizer"), { waitUntil: "domcontentloaded" });
  await expect
    .poll(
      () => page.locator("main").evaluate((el) => el.textContent?.trim().length ?? 0),
      { message: "image-resizer rendered", timeout: 20_000 },
    )
    .toBeGreaterThan(40);
}

/**
 * The queue's picker is the page's only file input, so this names it rather than
 * guessing a trigger button: the empty state's dropzone is a div, and the
 * "Add files" control only exists once something is queued.
 */
async function queueFiles(page: Page, paths: string[]): Promise<void> {
  await page.locator('input[type="file"]').setInputFiles(paths);
}

const exportButton = (page: Page, label: string) =>
  page.getByRole("button", { name: label, exact: true });

const widthField = (page: Page) => page.getByLabel("Width (px)");
const heightField = (page: Page) => page.getByLabel("Target height (px)");
const percentField = (page: Page) => page.getByLabel("Percentage");

/** PNG's IHDR: the size the encoder actually wrote, not the size we asked for. */
function pngSize(bytes: Buffer): { width: number; height: number } {
  expect(bytes.subarray(0, 8).toString("hex"), "PNG signature").toBe(
    "89504e470d0a1a0a",
  );
  expect(bytes.subarray(12, 16).toString("ascii"), "IHDR chunk").toBe("IHDR");
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
}

test.describe("image-resizer: the batch surface", () => {
  test("an empty page promises the trio and refuses export", async ({ page }) => {
    const errors = trackErrors(page);
    await openResizer(page);

    await expect(
      page.getByText("PNG, JPG, WebP supported (max 20 MB)"),
      "the dropzone states the intake's own boundary",
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Clear" }),
      "the queue header, with its counts and its Clear, only exists once there is a queue"
    ).toHaveCount(0);

    for (const label of ["JPG", "WEBP", "PNG"]) {
      await expect(exportButton(page, label), `${label} disabled at rest`).toBeDisabled();
    }
    await expect(
      page.getByText("Add at least one readable file to enable export."),
      "the reason is stated, not just implied by a grey button",
    ).toBeVisible();
    await expect(page.getByText("Waiting", { exact: true })).toBeVisible();
    await expect(page.getByText("at most 16384 px", { exact: true })).toBeVisible();
    expect(realErrors(errors)).toEqual([]);
  });

  test("a mixed batch prints each file's own maths, not one shared pair", async ({
    page,
  }) => {
    const errors = trackErrors(page);
    await openResizer(page);
    await queueFiles(page, [FIXTURES.textImage, FIXTURES.facePhoto]);

    await expect(page.getByText("Files (2)", { exact: true })).toBeVisible();
    await expect(
      page.getByText("1080 px wide, each shape kept · one ZIP"),
      "the header states the rule the rows then follow",
    ).toBeVisible();

    // The two fixtures have different ratios, so a lock that paired one width
    // with one height would print the same target twice. These numbers are the
    // sources' own: 840x566 and 896x1200 scaled to width 1080.
    await expect(page.getByText(/840 x 566 → 1080 x 728/)).toBeVisible();
    await expect(page.getByText(/896 x 1200 → 1080 x 1446/)).toBeVisible();
    await expect(page.getByText("This shape will be stretched.")).toHaveCount(0);

    await expect(page.getByText("Ready", { exact: true })).toBeVisible();
    await expect(page.getByText("2 queued", { exact: true })).toBeVisible();
    expect(realErrors(errors)).toEqual([]);
  });

  test("percentage mode scales each file against its own size", async ({
    page,
  }) => {
    const errors = trackErrors(page);
    await openResizer(page);
    await queueFiles(page, [FIXTURES.textImage, FIXTURES.facePhoto]);

    await page.getByRole("switch", { name: "Scale by percentage" }).click();
    await percentField(page).fill("50");

    await expect(page.getByText(/840 x 566 → 420 x 283/)).toBeVisible();
    await expect(page.getByText(/896 x 1200 → 448 x 600/)).toBeVisible();
    await expect(
      page.getByText("50 % of each source · one ZIP"),
      "the header follows the mode"
    ).toBeVisible();
    await expect(widthField(page)).toHaveCount(0);
    expect(realErrors(errors)).toEqual([]);
  });

  test("an exact pair is applied exactly, and the rows that stretch say so", async ({
    page,
  }) => {
    const errors = trackErrors(page);
    await openResizer(page);
    await queueFiles(page, [FIXTURES.textImage, FIXTURES.facePhoto]);

    await page.getByRole("switch", { name: "Keep each shape" }).click();
    await widthField(page).fill("1000");
    await heightField(page).fill("1000");

    await expect(page.getByText(/840 x 566 → 1000 x 1000/)).toBeVisible();
    await expect(page.getByText(/896 x 1200 → 1000 x 1000/)).toBeVisible();
    await expect(
      page.getByText("This shape will be stretched."),
      "both sources are 4:3-ish and portrait, so neither keeps its shape"
    ).toHaveCount(2);
    await expect(
      page.getByText(
        "Used exactly as written, so files with another ratio are stretched. The rows say which.",
      ),
      "the field's own hint matches the state it is in"
    ).toBeVisible();
    expect(realErrors(errors)).toEqual([]);
  });

  test("a preset writes an exact pair and unlocks the shape", async ({ page }) => {
    const errors = trackErrors(page);
    await openResizer(page);

    // `CreatorSelect` is a button + always-mounted listbox, so the panel has to
    // open before an option is clickable (PG-25). PG-36 attached the caption to
    // the trigger, so the name reaches that button.
    await page.getByLabel("Preset").first().click();
    await page
      .getByRole("listbox")
      .getByRole("button", { name: /^HD 1280 x 720/ })
      .click();

    await expect(widthField(page)).toHaveValue("1280");
    await expect(heightField(page)).toHaveValue("720");
    await expect(
      page.getByRole("switch", { name: "Keep each shape" }),
      "a preset is a pair, and a locked resolver would ignore the height"
    ).toHaveAttribute("aria-checked", "false");
    expect(realErrors(errors)).toEqual([]);
  });

  test("reset puts the panel back and reads clean again", async ({ page }) => {
    const errors = trackErrors(page);
    await openResizer(page);

    const reset = page.getByRole("button", { name: "Reset", exact: true });
    await expect(reset, "an untouched panel is not dirty").toBeDisabled();

    await widthField(page).fill("640");
    await page.getByRole("switch", { name: "Keep each shape" }).click();
    await expect(reset, "two changed controls make it dirty").toBeEnabled();

    await reset.click();
    await expect(widthField(page)).toHaveValue("1080");
    await expect(heightField(page)).toHaveCount(0);
    await expect(reset, "back on defaults, so clean").toBeDisabled();
    expect(realErrors(errors)).toEqual([]);
  });

  test("one unreadable file refuses the whole pick, and queues nothing", async ({
    page,
  }) => {
    const errors = trackErrors(page);
    await openResizer(page);
    await queueFiles(page, [FIXTURES.textImage, FIXTURES.invalidText]);

    await expect(
      page.getByText(/Invalid image format/),
      "the shared validator's sentence"
    ).toBeVisible();
    await expect(
      page.getByText("Files (2)", { exact: true }),
      "all-or-nothing intake: the valid half is not queued behind the error"
    ).toHaveCount(0);

    await queueFiles(page, [FIXTURES.textImage]);
    await expect(page.getByText("Files (1)", { exact: true })).toBeVisible();
    expect(realErrors(errors)).toEqual([]);
  });

  test("the archive really contains the sizes the rows promised", async ({
    page,
  }) => {
    test.setTimeout(120_000);
    const errors = trackErrors(page);
    await openResizer(page);
    await queueFiles(page, [FIXTURES.textImage, FIXTURES.facePhoto]);
    await expect(page.getByText("Files (2)", { exact: true })).toBeVisible();

    const download = await expectDownload(
      page,
      () => exportButton(page, "PNG").click(),
      { extension: "zip" },
    );
    expect(
      download.suggestedFilename(),
      "one archive for the batch, named for what is in it"
    ).toBe("resized-2 images.png.zip");

    const zip = await JSZip.loadAsync(fs.readFileSync((await download.path())!));
    const names = Object.keys(zip.files).sort();
    expect(
      names,
      "entry names carry the target size the row printed"
    ).toEqual([
      "face-photo_1080x1446.png",
      "text-image_1080x728.png",
    ]);

    for (const [name, expected] of [
      ["text-image_1080x728.png", { width: 1080, height: 728 }],
      ["face-photo_1080x1446.png", { width: 1080, height: 1446 }],
    ] as const) {
      const bytes = await zip.file(name)!.async("nodebuffer");
      expect(pngSize(bytes), `${name} encodes at the promised size}`).toEqual(
        expected,
      );
    }

    // The claim a format list cannot make: the canvas the batch exported is
    // readable and not blank, i.e. the resample drew real pixels rather than
    // handing back a tainted or empty draw. Read one member back through the
    // page's own decoder.
    const probe = await zip.file("text-image_1080x728.png")!.async("base64");
    const pixels = await page.evaluate(async (data) => {
      const blob = await (await fetch(`data:image/png;base64,${data}`)).blob();
      const bitmap = await createImageBitmap(blob);
      const canvas = document.createElement("canvas");
      canvas.width = bitmap.width;
      canvas.height = bitmap.height;
      const context = canvas.getContext("2d")!;
      context.drawImage(bitmap, 0, 0);
      const samples = context.getImageData(0, 0, canvas.width, canvas.height).data;
      const colours = new Set<string>();
      for (let i = 0; i < samples.length; i += 4) {
        colours.add(`${samples[i]},${samples[i + 1]},${samples[i + 2]}`);
      }
      return {
        size: [bitmap.width, bitmap.height],
        distinct: colours.size,
      };
    }, probe);
    expect(pixels.size, "the member decodes at its own size").toEqual([1080, 728]);
    expect(
      pixels.distinct,
      "the export carries drawn detail, not one flat colour"
    ).toBeGreaterThan(2);

    await expect(page.getByText("Ready", { exact: true })).toBeVisible();
    await expect(
      page.getByText(/^2 PNG, \d/),
      "the Last archive cell reports the run"
    ).toBeVisible();
    await expect(
      page.getByText(/Wrote text-image_1080x728\.png/).first(),
      "each row names the entry it became"
    ).toBeVisible();

    // The batch's other two buttons are the same queue through a lossy encoder,
    // and a ZIP member is where a `toBlob("image/jpeg")` actually has to land.
    const jpg = await expectDownload(
      page,
      () => exportButton(page, "JPG").click(),
      { extension: "zip" },
    );
    expect(jpg.suggestedFilename()).toBe("resized-2 images.jpg.zip");
    const jpgZip = await JSZip.loadAsync(fs.readFileSync((await jpg.path())!));
    expect(Object.keys(jpgZip.files).sort()).toEqual([
      "face-photo_1080x1446.jpg",
      "text-image_1080x728.jpg",
    ]);
    const jpgHead = (await jpgZip.file("text-image_1080x728.jpg")!.async("nodebuffer"))
      .subarray(0, 2)
      .toString("hex");
    expect(jpgHead, "the member is a real JPEG, not a PNG under a .jpg name").toBe(
      "ffd8",
    );
    await expect(
      page.getByText(/^2 JPG, \d/),
      "the Last archive cell reports the newest run"
    ).toBeVisible();
    expect(realErrors(errors)).toEqual([]);
  });

  test("a row past the measured bound is skipped out loud, and an all-skipped queue delivers nothing", async ({
    page,
  }) => {
    test.setTimeout(120_000);
    const errors = trackErrors(page);
    await openResizer(page);
    await queueFiles(page, [FIXTURES.facePhoto]);
    await expect(page.getByText("Files (1)", { exact: true })).toBeVisible();

    // 896 x 1200 kept to width 16384 asks for a side beyond the bound the
    // browser was measured at, so the refusal has to arrive before the work.
    await widthField(page).fill("16384");
    await expect(
      page.getByText(/Skipped: 16384 x \d+ exceeds the 16384 px limit/),
      "the row says which side crossed, in the sentence the arithmetic produces"
    ).toBeVisible();
    await expect(
      page.getByText("1 file is over the limit and will be skipped"),
    ).toBeVisible();
    await expect(page.getByText("Partial", { exact: true })).toBeVisible();
    await expect(
      page.getByText("1 queued, 1 skipped", { exact: true }),
      "the count admits the row it will not write"
    ).toBeVisible();
    await expect(
      page.getByText(
        "The limit applies per file, so a row can be skipped while its neighbours are written.",
      )
    ).toBeVisible();

    await exportButton(page, "PNG").click();
    const delivery = await page
      .waitForEvent("download", { timeout: 8_000 })
      .then(() => "downloaded")
      .catch(() => "none");
    expect(
      delivery,
      "an archive with nothing in it is not a delivery"
    ).toBe("none");
    await expect(
      page.getByRole("alert"),
      "and the refusal is still said when nothing else happened"
    ).toContainText(/exceeds the 16384 px limit/);

    // The same settings still write the file that fits, so the refusal is per
    // row rather than a lock on the tool.
    await queueFiles(page, [FIXTURES.textImage]);
    await expect(page.getByText("Files (2)", { exact: true })).toBeVisible();
    await expect(page.getByText(/840 x 566 → 16384 x 11040/)).toBeVisible();
    const partial = await expectDownload(
      page,
      () => exportButton(page, "PNG").click(),
      { extension: "zip" },
    );
    const zip = await JSZip.loadAsync(fs.readFileSync((await partial.path())!));
    expect(Object.keys(zip.files)).toEqual(["text-image_16384x11040.png"]);
    expect(realErrors(errors)).toEqual([]);
  });
});
