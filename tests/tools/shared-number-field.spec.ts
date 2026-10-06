import { expect, test } from "@playwright/test";
import fs from "node:fs";
import { appUrl, FIXTURES, realErrors, trackErrors } from "../helpers/app";
import { uploadImage } from "../helpers/upload";
import { expectDownload } from "../helpers/downloads";

// IN-01 item 2 (Stage 1): the numeric field is one shared control.
// `tests/unit/number-field-contract.test.ts` folds the parse/clamp logic and the
// markup it must not change. Only the browser can show the three things the
// census said were actually broken, because all three are about what happens
// while a person types:
//
//   1. the field had no accessible name (the label was an unattached sibling),
//   2. `min`/`max` were advertised and never enforced on typed input,
//   3. `Number(v) || fallback` made an emptied field snap back to a magic number,
//      so it could not be corrected by hand.
//
// /bluearchive-logo is the migrated route (its per-feature clone was retired).

const xField = (page: import("@playwright/test").Page) =>
  page.getByLabel("X Offset", { exact: true });

test.describe("shared number field", () => {
  test("the field answers to its label, and each one is its own control", async ({
    page,
  }) => {
    const errors = trackErrors(page);
    await page.goto(appUrl("/bluearchive-logo"));

    await expect(
      xField(page),
      "one spinbutton is named by the visible label text",
    ).toHaveCount(1);
    await expect(
      page.getByLabel("Y Offset", { exact: true }),
      "the sibling field keeps its own name, not the first one's",
    ).toHaveCount(1);

    expect(await xField(page).inputValue(), "renders the committed value").not.toBe(
      "",
    );
    expect(realErrors(errors), "no page errors on load").toEqual([]);
  });

  test("a typed value out of range is refused on commit, not smuggled through", async ({
    page,
  }) => {
    const errors = trackErrors(page);
    await page.goto(appUrl("/bluearchive-logo"));

    // 500 is outside the declared -120..120; before this control the value went
    // straight into state, because a controlled input never clamps typing.
    await xField(page).fill("500");
    await xField(page).blur();
    await expect(
      xField(page),
      "blur brings the value back inside the advertised range",
    ).toHaveValue("120");

    await xField(page).fill("-400");
    await xField(page).blur();
    await expect(xField(page), "the floor is enforced too").toHaveValue("-120");

    expect(realErrors(errors), "no page errors while clamping").toEqual([]);
  });

  test("an intermediate keystroke stays typeable instead of jumping", async ({
    page,
  }) => {
    const errors = trackErrors(page);
    await page.goto(appUrl("/bluearchive-logo"));

    const field = xField(page);
    await field.click({ clickCount: 3 });
    // "-30" cannot be typed in a -120..120 box if "-" or "3" is clamped away on
    // every change event, which is what a clamp-on-change control would do.
    await field.pressSequentially("-3", { delay: 25 });
    await expect(field, "the draft is what the user typed").toHaveValue("-3");
    await field.pressSequentially("0", { delay: 25 });
    await expect(field, "and it completes to the intended value").toHaveValue(
      "-30",
    );

    await field.blur();
    await expect(field, "a valid value survives blur untouched").toHaveValue(
      "-30",
    );
    expect(realErrors(errors), "no page errors while typing").toEqual([]);
  });

  test("the field can be emptied, and emptying it does not invent a value", async ({
    page,
  }) => {
    const errors = trackErrors(page);
    await page.goto(appUrl("/bluearchive-logo"));

    const field = xField(page);
    await field.fill("40");
    await field.blur();
    await expect(field).toHaveValue("40");

    await field.click({ clickCount: 3 });
    await field.press("Delete");
    await expect(
      field,
      "clearing leaves an empty field, not the old `|| fallback` magic number",
    ).toHaveValue("");

    await field.blur();
    await expect(
      field,
      "blur without a parseable draft restores the committed value",
    ).toHaveValue("40");

    expect(realErrors(errors), "no page errors around the empty state").toEqual([]);
  });
});

// Batch 1 of the numeric family (`reports/54` §13): the four inline inputs in
// `image-to-ascii`'s render card, migrated onto the shared control with their
// bounds unchanged and their `Number(v) || fallback` guards removed. This route
// closes the gap report 54 named: the draft model was proven against the
// input's own value, never against a live preview the value drives. Here width
// is the renderer's own column count (`useAsciiRenderer.ts:26`), so a typed
// width is measurable in the output.

/**
 * The numeric field that names itself `name`. Scoped to the number-input role
 * because a name alone can be ambiguous now: PG-36 gave `CreatorSelect`'s
 * trigger a name of caption + current value, so "Custom width" is also the
 * trigger's name once that preset is selected. The role keeps the claim this
 * helper exists to make — a `NumberField` whose own caption names it.
 */
const numberFieldByLabel = (page: import("@playwright/test").Page, name: string) =>
  page.getByRole("spinbutton", { name, exact: true });

/** `fixScaling` doubles the width: the viewport renders 2 * width columns. */
async function longestPreviewLine(
  page: import("@playwright/test").Page,
): Promise<number> {
  const text = await page.locator("pre").first().textContent();
  return (text ?? "")
    .split("\n")
    .reduce((longest, line) => Math.max(longest, line.length), 0);
}

test.describe("numeric batch — image-to-ascii", () => {
  test("the card's four numeric fields are four separate named controls", async ({
    page,
  }) => {
    const errors = trackErrors(page);
    await page.goto(appUrl("/image-to-ascii"));

    for (const [name, value] of [
      ["Size Width", "72"],
      ["Size Height", "48"],
      ["Scale X", "1"],
      ["Scale Y", "1"],
    ] as const) {
      await expect(
        numberFieldByLabel(page, name),
        `${name} is named by its own label`,
      ).toHaveCount(1);
      await expect(numberFieldByLabel(page, name)).toHaveValue(value);
    }

    expect(realErrors(errors), "no page errors on the migrated card").toEqual([]);
  });

  test("the bounds the card declares are the bounds the field enforces", async ({
    page,
  }) => {
    const errors = trackErrors(page);
    await page.goto(appUrl("/image-to-ascii"));

    const width = numberFieldByLabel(page, "Size Width");
    await width.fill("500");
    await width.blur();
    await expect(width, "max 240, enforced on commit").toHaveValue("240");

    await width.fill("2");
    await width.blur();
    await expect(width, "min 8, enforced on commit").toHaveValue("8");

    const scaleX = numberFieldByLabel(page, "Scale X");
    await scaleX.fill("9");
    await scaleX.blur();
    await expect(
      scaleX,
      "the scale pair keeps its own 0.1..3 range",
    ).toHaveValue("3");

    expect(realErrors(errors), "no page errors while clamping").toEqual([]);
  });

  test("the preview follows the draft, and an empty field commits nothing", async ({
    page,
  }) => {
    test.setTimeout(180_000);
    const errors = trackErrors(page);
    await page.goto(appUrl("/image-to-ascii"));
    await uploadImage(page, FIXTURES.smallImage);

    const width = numberFieldByLabel(page, "Size Width");
    const columns = () => longestPreviewLine(page);

    await expect
      .poll(columns, {
        message: "the default width 72 renders its own column count",
        timeout: 90_000,
      })
      .toBe(144);

    // No blur: the draft commits on change, so the preview moves while the
    // person is still typing — the behaviour the census said the tools rely on.
    await width.fill("100");
    await expect
      .poll(columns, {
        message: "the preview follows the typed width before any blur",
        timeout: 90_000,
      })
      .toBe(200);
    await expect(width, "the field still shows what was typed").toHaveValue("100");

    await width.click({ clickCount: 3 });
    await width.press("Delete");
    await expect(width, "clearing does not invent a value").toHaveValue("");
    expect(
      await columns(),
      "an unparseable draft never reaches the renderer",
    ).toBe(200);

    await width.blur();
    await expect(width, "blur restores the last committed value").toHaveValue(
      "100",
    );
    expect(await columns(), "and the preview is unchanged by that").toBe(200);

    expect(
      realErrors(errors),
      "no page errors while the preview follows typing",
    ).toEqual([]);
  });
});

// Batch 2 (`contexts/09` §10): the two inline inputs `html-to-image` only shows
// once a person picks the custom viewport preset. Two things make this route
// worth its own batch rather than a third assertion on the same control: the
// fields are conditional, so an attribute swap that lost the preset gate would
// hide them entirely, and their bounds differ from each other (width caps at
// 2200, height at 2400), so a shared constant would pass one field and fail the
// other. The measurable surface is the export card's "Viewport" row, which
// reports the viewport the capture actually rendered at
// (`useHtmlToImage.ts:136`).

/** `CreatorSelect` is a button + always-mounted listbox, not a native select.
 *  PG-36 attached its caption to the trigger, so the name reaches it. */
async function selectOption(
  page: import("@playwright/test").Page,
  labelText: string,
  optionLabel: string,
): Promise<void> {
  await page.getByLabel(labelText).first().click();
  await page
    .getByRole("listbox")
    .getByRole("button", { name: new RegExp(`^${optionLabel}`) })
    .click();
}

/** The export card's metadata row for `label`, read without waiting. */
function metadataRow(
  page: import("@playwright/test").Page,
  label: string,
): Promise<string | null> {
  return page.evaluate((wanted) => {
    for (const node of [...document.querySelectorAll("p")]) {
      if ((node.textContent || "").trim() === wanted) {
        return node.nextElementSibling?.textContent?.trim() ?? null;
      }
    }
    return null;
  }, label);
}

test.describe("numeric batch — html-to-image", () => {
  test("the custom size pair stays behind its preset and names itself", async ({
    page,
  }) => {
    const errors = trackErrors(page);
    await page.goto(appUrl("/html-to-image"));

    await expect(
      numberFieldByLabel(page, "Custom width"),
      "the default preset hides the width field, as before",
    ).toHaveCount(0);
    await expect(
      numberFieldByLabel(page, "Custom height"),
      "and the height field",
    ).toHaveCount(0);

    await selectOption(page, "Viewport preset", "Custom width");
    await selectOption(page, "Viewport height", "Custom height");

    await expect(
      numberFieldByLabel(page, "Custom width"),
      "one field per dimension, each named by its own label",
    ).toHaveCount(1);
    await expect(
      numberFieldByLabel(page, "Custom height"),
      "the second keeps its own name",
    ).toHaveCount(1);
    await expect(numberFieldByLabel(page, "Custom width")).toHaveValue("1280");
    await expect(numberFieldByLabel(page, "Custom height")).toHaveValue("900");

    expect(realErrors(errors), "no page errors on the migrated card").toEqual([]);
  });

  test("each dimension enforces the bounds it declares, not a shared pair", async ({
    page,
  }) => {
    const errors = trackErrors(page);
    await page.goto(appUrl("/html-to-image"));
    await selectOption(page, "Viewport preset", "Custom width");
    await selectOption(page, "Viewport height", "Custom height");

    const width = numberFieldByLabel(page, "Custom width");
    await width.fill("3000");
    await width.blur();
    await expect(width, "width caps at 2200").toHaveValue("2200");

    await width.fill("10");
    await width.blur();
    await expect(width, "and floors at 320").toHaveValue("320");

    const height = numberFieldByLabel(page, "Custom height");
    await height.fill("3000");
    await height.blur();
    await expect(
      height,
      "height keeps its own 2400 cap, so one constant cannot serve both",
    ).toHaveValue("2400");

    expect(realErrors(errors), "no page errors while clamping").toEqual([]);
  });

  test("the capture follows the typed viewport, and an empty field commits nothing", async ({
    page,
  }) => {
    test.setTimeout(240_000);
    const errors = trackErrors(page);
    await page.goto(appUrl("/html-to-image"));
    await selectOption(page, "Viewport preset", "Custom width");
    await selectOption(page, "Viewport height", "Custom height");

    const width = numberFieldByLabel(page, "Custom width");
    const readout = () => metadataRow(page, "Viewport");

    await expect
      .poll(readout, {
        message: "the custom preset renders at the committed 1280 x 900",
        timeout: 120_000,
      })
      .toBe("1280 x 900");

    // No blur between typing and the check: the draft commits on change, so the
    // render tracks the field while the person is still typing.
    await width.fill("400");
    await expect
      .poll(readout, {
        message: "the capture re-renders at the typed width before any blur",
        timeout: 120_000,
      })
      .toBe("400 x 900");
    await expect(width, "the field still shows what was typed").toHaveValue("400");

    await width.click({ clickCount: 3 });
    await width.press("Delete");
    await expect(width, "clearing does not invent the old 1280").toHaveValue("");
    expect(await readout(), "and no render is triggered by an empty draft").toBe(
      "400 x 900",
    );

    await width.blur();
    await expect(width, "blur restores the last committed value").toHaveValue(
      "400",
    );
    expect(await readout(), "with the capture unchanged").toBe("400 x 900");

    expect(
      realErrors(errors),
      "no page errors while the capture follows typing",
    ).toEqual([]);
  });
});

// Batch 3 of the numeric family (`reports/56` §12): `image-to-emoji-mosaic`'s
// columns/rows pair. It is the first route to reach the control's `disabled`
// limb — the aspect-ratio lock computes rows from the source image, so the
// field is inert while the lock is on (`emojiConstants.ts:13` ships it on).
// The observable surface is the settings card's `Grid` chip
// (`EmojiMosaicSettingsCard.tsx:40`), which prints the live
// "columns x rows-or-auto" summary (`useImageToEmojiMosaic.ts:127-129`).

const gridChip = (page: import("@playwright/test").Page) =>
  page.locator("span", { hasText: /^Grid / }).first();

const aspectCheckbox = (page: import("@playwright/test").Page) =>
  // The row's `<label>` wraps the input and its description, so the accessible
  // name is the whole sentence.
  page.getByRole("checkbox", { name: /Preserve aspect ratio/ });

async function setAspectLock(
  page: import("@playwright/test").Page,
  on: boolean,
): Promise<void> {
  if ((await aspectCheckbox(page).isChecked()) === on) return;
  // The input itself is `sr-only` and its label intercepts the pointer, exactly
  // like `lowres.spec.ts:83`'s checkbox rows — so the click a person makes is on
  // the label text, not on the input.
  await page.getByText("Preserve aspect ratio", { exact: true }).click();
  if (on) {
    await expect(aspectCheckbox(page)).toBeChecked();
    return;
  }
  await expect(aspectCheckbox(page)).not.toBeChecked();
}

test.describe("numeric batch — image-to-emoji-mosaic", () => {
  test("the pair names itself, and the aspect-ratio lock keeps Rows inert", async ({
    page,
  }) => {
    const errors = trackErrors(page);
    await page.goto(appUrl("/image-to-emoji-mosaic"));

    const columns = numberFieldByLabel(page, "Columns");
    const rows = numberFieldByLabel(page, "Rows");
    await expect(columns, "one spinbutton per field, each named").toHaveCount(1);
    await expect(rows, "the sibling keeps its own name").toHaveCount(1);
    await expect(columns).toHaveValue("56");
    await expect(rows).toHaveValue("36");

    await expect(
      rows,
      "the lock is on by default, so Rows refuses input as it always did",
    ).toBeDisabled();
    expect(await gridChip(page).textContent(), "rows are computed, not typed").toContain(
      "Grid 56 x auto",
    );

    await setAspectLock(page, false);
    await expect(rows, "releasing the lock hands the field back").toBeEnabled();
    expect(await gridChip(page).textContent(), "and the summary shows the number").toContain(
      "Grid 56 x 36",
    );

    await setAspectLock(page, true);
    await expect(rows, "the lock reclaims it").toBeDisabled();
    expect(await gridChip(page).textContent(), "back to auto").toContain(
      "Grid 56 x auto",
    );

    expect(realErrors(errors), "no page errors around the disabled limb").toEqual([]);
  });

  test("each field enforces the bounds the card declares", async ({ page }) => {
    const errors = trackErrors(page);
    await page.goto(appUrl("/image-to-emoji-mosaic"));

    const columns = numberFieldByLabel(page, "Columns");
    await columns.fill("500");
    await columns.blur();
    await expect(columns, "max 120, enforced on commit").toHaveValue("120");

    await columns.fill("2");
    await columns.blur();
    await expect(columns, "min 8, enforced on commit").toHaveValue("8");

    await setAspectLock(page, false);
    const rows = numberFieldByLabel(page, "Rows");
    await rows.fill("999");
    await rows.blur();
    await expect(rows, "the locked sibling declares the same pair of bounds").toHaveValue(
      "120",
    );

    expect(realErrors(errors), "no page errors while clamping").toEqual([]);
  });

  test("the summary follows the typed columns, and an empty field commits nothing", async ({
    page,
  }) => {
    const errors = trackErrors(page);
    await page.goto(appUrl("/image-to-emoji-mosaic"));

    const columns = numberFieldByLabel(page, "Columns");
    const summary = () => gridChip(page).textContent();

    expect(await summary(), "the default pair").toContain("Grid 56 x auto");

    await columns.fill("40");
    await expect
      .poll(summary, {
        message: "the chip tracks the number while it is being typed",
      })
      .toContain("Grid 40 x auto");

    await columns.click({ clickCount: 3 });
    await page.keyboard.press("Delete");
    await expect(columns, "the field can be emptied").toHaveValue("");
    expect(await summary(), "emptying it invents no column count").toContain(
      "Grid 40 x auto",
    );

    await columns.blur();
    await expect(
      columns,
      "blur without a parseable draft brings the committed value back",
    ).toHaveValue("40");
    expect(await summary(), "and the summary never moved").toContain("Grid 40 x auto");

    expect(realErrors(errors), "no page errors around the empty state").toEqual([]);
  });
});

// Batch 4 (`contexts/09` §10): `advanced-cropper`'s Output Width. It is the first
// route in this family whose number has no on-screen readout — the preview canvas
// is sized by `getPreviewDimensions` (`cropRenderer.ts:132`), never from the field
// — so the honest oracle is the artifact: `exportCroppedImage` makes the canvas
// `round(outputWidth * scaleMultiplier)` wide (`cropRenderer.ts:149-153`) and the
// PNG header carries that number back out. That is also where the removed
// `|| 1200` guard used to do its damage: emptying the field rewrote the *export*,
// not just the box. The default scale multiplier is 1 and the default aspect
// preset is Square (`cropConstants.ts:66-81`), so a typed width is the exported
// width in pixels, with no arithmetic between.

const pngWidth = async (
  download: import("@playwright/test").Download,
): Promise<number> => fs.readFileSync((await download.path())!).readUInt32BE(16);

const exportPng = (page: import("@playwright/test").Page) =>
  page.getByRole("button", { name: "PNG", exact: true });

/** Export once and read the raster's own width back out of its header. */
async function exportedWidth(
  page: import("@playwright/test").Page,
): Promise<number> {
  const button = exportPng(page);
  // The button is disabled while an export is in flight (`ExportCard.tsx:33`), so
  // this is the barrier that keeps two consecutive crops from collapsing into one.
  await expect(button, "the previous export finished").toBeEnabled();
  const download = await expectDownload(page, () => button.click(), {
    extension: "png",
  });
  return pngWidth(download);
}

test.describe("numeric batch — advanced-cropper", () => {
  test("the field names itself and enforces the bounds the card declares", async ({
    page,
  }) => {
    const errors = trackErrors(page);
    await page.goto(appUrl("/advanced-cropper"));

    const width = numberFieldByLabel(page, "Output Width");
    await expect(width, "one spinbutton, named by its own label").toHaveCount(1);
    await expect(width, "the card's default").toHaveValue("1200");

    await width.fill("3500");
    await width.blur();
    await expect(width, "max 3000, enforced on commit").toHaveValue("3000");

    await width.fill("100");
    await width.blur();
    await expect(width, "min 256, enforced on commit").toHaveValue("256");

    expect(realErrors(errors), "no page errors while clamping").toEqual([]);
  });

  test("the export comes back at the width just typed, with no blur in between", async ({
    page,
  }) => {
    test.setTimeout(180_000);
    const errors = trackErrors(page);
    await page.goto(appUrl("/advanced-cropper"));
    await uploadImage(page, FIXTURES.smallImage);

    const width = numberFieldByLabel(page, "Output Width");
    await expect(
      exportPng(page),
      "export unlocks once there is an image",
    ).toBeEnabled({ timeout: 90_000 });

    expect(
      await exportedWidth(page),
      "the default 1200 is the raster the card shipped",
    ).toBe(1200);

    await width.fill("384");
    await expect(width, "the field still shows what was typed").toHaveValue("384");
    expect(
      await exportedWidth(page),
      "the draft commits on change, so the file is cut at the typed width",
    ).toBe(384);

    expect(realErrors(errors), "no page errors around the export").toEqual([]);
  });

  test("an empty field reaches neither the box nor the file", async ({ page }) => {
    test.setTimeout(180_000);
    const errors = trackErrors(page);
    await page.goto(appUrl("/advanced-cropper"));
    await uploadImage(page, FIXTURES.smallImage);

    const width = numberFieldByLabel(page, "Output Width");
    await expect(exportPng(page)).toBeEnabled({ timeout: 90_000 });

    await width.fill("384");
    expect(await exportedWidth(page), "committed by the draft").toBe(384);

    await width.click({ clickCount: 3 });
    await width.press("Delete");
    await expect(
      width,
      "clearing leaves an empty field, not the old magic 1200",
    ).toHaveValue("");
    expect(
      await exportedWidth(page),
      "and the export keeps the last real width instead of inventing one",
    ).toBe(384);

    await width.blur();
    await expect(
      width,
      "blur without a parseable draft restores the committed value",
    ).toHaveValue("384");
    expect(await exportedWidth(page), "still the same raster").toBe(384);

    expect(realErrors(errors), "no page errors around the empty state").toEqual([]);
  });
});

// Batch 5 (`contexts/09` §10) is the end of the family: `svg-converter`'s
// Width/Height pair, the last two inline `type="number"` inputs under src/features.
// Two things separate it from the four batches before it, and the browser is the
// only place either is observable.
//
// It declares no bounds. `usableSvgSize` (`svgConverter.ts:38`) accepts any finite
// size of at least a pixel, so the honest assertion here is the *absence* of
// clamping — inventing a `min`/`max` to make this pair look like the other ten
// would advertise a policy the artifact does not implement.
//
// And its fold had no magic number to remove: `Number("")` reached the state as a
// plain `0`, the converter refused `0` and fell back to the source dimension, so
// clearing Width silently resized the *document* while the box showed a number
// nobody typed. The exported SVG's declared `width`/`height` is therefore the
// oracle, read off the preview's data-URI — which is the same `svgOutput` string
// the Download button writes, pinned byte-for-byte by `svg-converter.spec.ts:144`.

const svgRoot = async (
  page: import("@playwright/test").Page,
): Promise<string> => {
  const src = await page
    .getByRole("img", { name: "Generated SVG preview" })
    .getAttribute("src");
  expect(src, "preview is a data-URI <img> (SEC-005 shape)").toMatch(
    /^data:image\/svg\+xml;charset=utf-8,/,
  );
  const text = decodeURIComponent(
    src!.replace(/^data:image\/svg\+xml;charset=utf-8,/, ""),
  );
  return /<svg[^>]*>/.exec(text)?.[0] ?? "";
};

/** The size the generated document declares, as `WIDTHxHEIGHT`. */
const declaredSize = async (
  page: import("@playwright/test").Page,
): Promise<string> => {
  const root = await svgRoot(page);
  const attr = (name: string): string | null =>
    new RegExp(`\\s${name}="([^"]*)"`).exec(root)?.[1] ?? null;
  return `${attr("width")}x${attr("height")}`;
};

const downloadSvg = (page: import("@playwright/test").Page) =>
  page.getByRole("button", { name: /Download SVG/ });

/**
 * `textImage` is 840x566, so the two axes seed to different numbers and a field
 * that writes into its neighbour's state cannot hide behind a square fixture.
 */
async function openSvgTool(page: import("@playwright/test").Page): Promise<void> {
  await page.goto(appUrl("/svg-converter"));
  await uploadImage(page, FIXTURES.textImage);
  await expect
    .poll(() => declaredSize(page), {
      message: "upload seeds both axes from the decoded image",
      timeout: 90_000,
    })
    .toBe("840x566");
  await expect(
    downloadSvg(page),
    "export unlocks once there is a document",
  ).toBeEnabled({ timeout: 120_000 });
}

test.describe("numeric batch — svg-converter", () => {
  test("the pair names itself and enforces no bounds the card never declared", async ({
    page,
  }) => {
    const errors = trackErrors(page);
    await page.goto(appUrl("/svg-converter"));

    const width = numberFieldByLabel(page, "Width");
    const height = numberFieldByLabel(page, "Height");
    await expect(
      width,
      "one spinbutton per field, each named by its own label",
    ).toHaveCount(1);
    await expect(height, "the sibling keeps its own name").toHaveCount(1);
    await expect(width, "the card's pre-upload default").toHaveValue("800");
    await expect(height, "and its own").toHaveValue("600");

    // Blur must leave an extreme alone here, where every other batch pulled it
    // back inside a declared range: the unit ledger pins these two as
    // `min: undefined, max: undefined` and `clampToRange` passes through.
    await width.fill("99999");
    await width.blur();
    await expect(width, "no ceiling advertised, so none invented").toHaveValue("99999");

    await width.fill("-99999");
    await width.blur();
    await expect(width, "and no floor either").toHaveValue("-99999");

    expect(realErrors(errors), "no page errors on the migrated card").toEqual([]);
  });

  test("the document declares the size just typed, with no blur in between", async ({
    page,
  }) => {
    test.setTimeout(240_000);
    const errors = trackErrors(page);
    await openSvgTool(page);

    const width = numberFieldByLabel(page, "Width");
    const height = numberFieldByLabel(page, "Height");

    await width.fill("300");
    await expect
      .poll(() => declaredSize(page), {
        message: "the typed width reaches the document before any blur",
        timeout: 90_000,
      })
      .toBe("300x566");
    await expect(width, "the field still shows what was typed").toHaveValue("300");
    await expect(
      metadataRow(page, "Output"),
      "the readout promises the size the document has",
    ).resolves.toBe("300×566");

    await height.fill("700");
    await expect
      .poll(() => declaredSize(page), {
        message: "the second axis is its own field, writing its own state",
        timeout: 90_000,
      })
      .toBe("300x700");

    // The unbounded contract, seen from the artifact side: 5000 is not a value the
    // card warns about, so it must reach the file rather than be clamped to a
    // ceiling nobody declared.
    await width.fill("5000");
    await expect
      .poll(() => declaredSize(page), {
        message: "a size no other batch would have allowed is kept verbatim",
        timeout: 90_000,
      })
      .toBe("5000x700");

    const download = await expectDownload(page, () => downloadSvg(page).click(), {
      extension: "svg",
    });
    const filePath = await download.path();
    expect(filePath, "download persisted").not.toBeNull();
    const fileRoot =
      /<svg[^>]*>/.exec(fs.readFileSync(filePath!, "utf8"))?.[0] ?? "";
    expect(
      fileRoot,
      "the file the user keeps is the document the preview showed",
    ).toBe(await svgRoot(page));
    expect(fileRoot, "and it declares the typed pair, unclamped").toContain(
      'width="5000" height="700"',
    );

    expect(realErrors(errors), "no page errors around the export").toEqual([]);
  });

  test("an emptied field reaches neither the box nor the document", async ({
    page,
  }) => {
    test.setTimeout(240_000);
    const errors = trackErrors(page);
    await openSvgTool(page);

    const width = numberFieldByLabel(page, "Width");
    await width.fill("300");
    await expect
      .poll(() => declaredSize(page), {
        message: "the marker width reaches the document",
        timeout: 90_000,
      })
      .toBe("300x566");

    await width.click({ clickCount: 3 });
    await width.press("Delete");
    await expect(
      width,
      'clearing leaves an empty field, not the 0 Number("") used to hand the state',
    ).toHaveValue("");
    // Waiting for nothing to move cannot be polled — an unchanged value returns on
    // the first tick — so this is a fixed settle past the 250 ms debounce and two
    // frames. The battery checks the window: putting the fold back has to fail here.
    await page.waitForTimeout(3_000);
    expect(
      await declaredSize(page),
      "and the document keeps its size instead of falling back to the source 840",
    ).toBe("300x566");

    await width.fill("400");
    await expect
      .poll(() => declaredSize(page), {
        message: "the field is still live after an uncommitted draft",
        timeout: 90_000,
      })
      .toBe("400x566");

    await width.click({ clickCount: 3 });
    await width.press("Delete");
    await width.blur();
    await expect(
      width,
      "blur without a parseable draft restores the committed value",
    ).toHaveValue("400");
    expect(await declaredSize(page), "the document never moved for the blur").toBe(
      "400x566",
    );

    const download = await expectDownload(page, () => downloadSvg(page).click(), {
      extension: "svg",
    });
    const filePath = await download.path();
    const fileRoot =
      /<svg[^>]*>/.exec(fs.readFileSync(filePath!, "utf8"))?.[0] ?? "";
    expect(fileRoot, "the file the user keeps says 400, not the source width").toContain(
      'width="400" height="566"',
    );

    expect(realErrors(errors), "no page errors around the empty state").toEqual([]);
  });
});
