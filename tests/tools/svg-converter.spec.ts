import { expect, test } from "@playwright/test";
import fs from "node:fs";
import { appUrl, FIXTURES, realErrors, trackErrors } from "../helpers/app";
import { expectRepaintGate } from "../helpers/artifact";
import { uploadImage } from "../helpers/upload";

// C1 functional gate for /svg-converter.
//
// The artifact is a hand-built SVG string (`lib/svgConverter.ts`), so every
// claim below is made against the exported file's TEXT, parsed — not against
// the file extension, the preview pixel, or the React state. Test 1 pins that
// the downloaded bytes equal the string the preview renders from, which is what
// lets tests 2–5 assert on the preview src (the same `svgOutput` the exporter
// writes) without re-downloading five times.

type SvgFacts = {
  root: string;
  viewBox: string | null;
  width: string | null;
  height: string | null;
  pathCount: number;
  closedCount: number;
  fills: string[];
  vertices: number;
  firstPath: string;
};

function attr(root: string, name: string): string | null {
  return new RegExp(`\\s${name}="([^"]*)"`).exec(root)?.[1] ?? null;
}

function svgFacts(svg: string): SvgFacts {
  const root = /<svg[^>]*>/.exec(svg)?.[0] ?? "";
  const paths = [...svg.matchAll(/<path\b[^>]*>/g)].map((m) => m[0]);
  return {
    root,
    viewBox: attr(root, "viewBox"),
    width: attr(root, "width"),
    height: attr(root, "height"),
    pathCount: paths.length,
    closedCount: (svg.match(/Z/g) ?? []).length,
    fills: [
      ...new Set(paths.map((p) => /fill="([^"]*)"/.exec(p)?.[1] ?? "unknown")),
    ],
    vertices: (svg.match(/L/g) ?? []).length,
    firstPath: paths[0] ?? "",
  };
}

/** The generated SVG, decoded from the preview's data-URI <img>. */
async function exportedText(page: import("@playwright/test").Page): Promise<string> {
  const src = await page
    .getByRole("img", { name: "Generated SVG preview" })
    .getAttribute("src");
  expect(src, "preview is a data-URI <img> (SEC-005 shape)").toMatch(
    /^data:image\/svg\+xml;charset=utf-8,/,
  );
  return decodeURIComponent(
    src!.replace(/^data:image\/svg\+xml;charset=utf-8,/, ""),
  );
}

async function factsOf(
  page: import("@playwright/test").Page,
): Promise<SvgFacts> {
  return svgFacts(await exportedText(page));
}

/** Poll a parsed property of the exported text until it reaches `want`.
 *  Deterministic where a fixed sleep is not: conversion is debounced 250 ms
 *  plus two frames, and a large image can take seconds. */
async function waitForFact<K extends keyof SvgFacts>(
  page: import("@playwright/test").Page,
  key: K,
  want: SvgFacts[K],
  why: string,
): Promise<void> {
  await expect
    .poll(() => factsOf(page).then((f) => f[key]), {
      message: why,
      timeout: 90_000,
    })
    .toEqual(want);
}

// IN-01 range batch B put these three sliders on shared/ui/RangeField, which
// associates each label with its input. Naming them is now both possible and
// stronger than the structural walk it replaces: that walk matched
// `div:has(> label:text-matches("^Colors\:"))` and would have kept passing on an
// unlabelled input, whereas a name-based query cannot resolve unless the
// association exists — measured before the migration, where it matched 0.
const rangeFor = (page: import("@playwright/test").Page, name: string) =>
  page.getByRole("slider", { name, exact: true });

/** The control's own readout — the nearest span preceding the track. With step
 *  controls the label row is no longer the input's direct sibling, so this is
 *  reached by document order rather than sibling traversal. */
const readoutOf = (page: import("@playwright/test").Page, name: string) =>
  rangeFor(page, name).locator("xpath=preceding::span[1]");

// IN-01 batch 5 gave these two fields their labels, so the tests can name them
// instead of counting `input[type="number"]` in DOM order — a field added above
// these two would have silently repointed every index below it.
const numberField = (page: import("@playwright/test").Page, name: string) =>
  page.getByLabel(name, { exact: true });

async function openTool(
  page: import("@playwright/test").Page,
  fixture: string,
): Promise<void> {
  await page.goto(appUrl("/svg-converter"));
  await uploadImage(page, fixture);
  await expect(page.getByRole("img", { name: "Generated SVG preview" })).toBeVisible(
    { timeout: 120_000 },
  );
  await expect(page.getByRole("button", { name: /Download SVG/ })).toBeEnabled({
    timeout: 120_000,
  });
}

test.describe("C1 svg-converter functional", () => {
  test("exports a real SVG document, named from the source file", async ({
    page,
  }) => {
    test.setTimeout(180_000);
    const errors = trackErrors(page);
    await openTool(page, FIXTURES.smallImage);

    const [download] = await Promise.all([
      page.waitForEvent("download", { timeout: 60_000 }),
      page.getByRole("button", { name: /Download SVG/ }).click(),
    ]);

    // Extension is REPLACED, not appended (`small-image.png` → `small-image.svg`).
    expect(download.suggestedFilename(), "export name").toBe("small-image.svg");

    const filePath = await download.path();
    expect(filePath, "download persisted").not.toBeNull();
    const text = fs.readFileSync(filePath!, "utf8");
    expect(text.length, "non-trivial document").toBeGreaterThan(200);

    const f = svgFacts(text);
    expect(f.root, "root element is a namespaced svg").toContain(
      '<svg xmlns="http://www.w3.org/2000/svg"',
    );
    expect(text.trimEnd().endsWith("</svg>"), "document is closed").toBe(true);
    // 128x128 is the fixture's own canvas size — the viewBox tracks the source,
    // so a wrong-source bug cannot hide behind a matching number.
    expect(f.viewBox, "viewBox is the source canvas").toBe("0 0 128 128");
    expect(f.pathCount, "at least one traced layer").toBeGreaterThan(0);
    expect(f.closedCount, "every contour is a closed path").toBe(f.pathCount);
    expect(f.firstPath, "path data starts at a moveto").toMatch(/^<path fill="rgb\(\d+,\d+,\d+\)" d="M[\d,]+ L/);

    // The seam: the file the user keeps is the string the preview showed them.
    expect(text, "exported bytes equal the preview artifact").toBe(
      await exportedText(page),
    );

    expect(realErrors(errors)).toEqual([]);
  });

  test("the size switch moves width/height, never the viewBox", async ({
    page,
  }) => {
    test.setTimeout(240_000);
    await openTool(page, FIXTURES.textImage); // 840x566, not square

    // Both fields are seeded from the decoded image on upload.
    await expect
      .poll(() => factsOf(page).then((f) => [f.viewBox, f.width, f.height]), {
        message: "upload seeds width/height from the image",
        timeout: 90_000,
      })
      .toEqual(["0 0 840 566", "840", "566"]);

    await numberField(page, "Height").fill("300");
    await waitForFact(page, "height", "300", "Height field reaches the document");
    expect((await factsOf(page)).viewBox, "viewBox unchanged by the field").toBe(
      "0 0 840 566",
    );

    // EV-138, leg one: the fitted state declares the typed box and carries no
    // root preserveAspectRatio, so the drawing is scaled uniformly *into* that
    // box — 840x566 art declared 5000x700 paints 1040x700 centred, never a
    // stretched 5000x700 (measured: .scratch/ev138-render.log).
    const on = await factsOf(page);
    expect(on.root, "fitted state emits no root preserveAspectRatio").not.toMatch(
      /preserveAspectRatio/i,
    );

    // With the switch off the emitted size is the canvas, whatever the field
    // says — the field value survives in the UI but must not leak into the file.
    await page.getByLabel(/Fit to Width\/Height/).uncheck();
    await waitForFact(
      page,
      "height",
      "566",
      "fitToWidthHeight=false falls back to the canvas height",
    );
    const off = await factsOf(page);
    expect(
      off.root,
      "and neither does the source-size state — the switch never touches aspect ratio",
    ).not.toMatch(/preserveAspectRatio/i);
    expect(off.viewBox).toBe("0 0 840 566");
    expect(off.width).toBe("840");
    expect(off.pathCount, "geometry is untouched by the output-size switch").toBeGreaterThan(
      0,
    );
  });

  test("Colors caps the emitted layers", async ({ page }) => {
    test.setTimeout(180_000);
    await openTool(page, FIXTURES.smallImage);

    await rangeFor(page, "Colors").press("Home"); // min = 2
    await waitForFact(page, "pathCount", 2, "Colors=2 emits two layers");
    const atMin = await factsOf(page);
    expect(atMin.fills.length, "one fill per layer").toBe(2);

    await rangeFor(page, "Colors").press("End"); // max = 32
    await waitForFact(
      page,
      "pathCount",
      32,
      "Colors=32 lifts the cap — the slider is not decorative",
    );
    const atMax = await factsOf(page);
    expect(atMax.fills.length).toBe(32);

    await rangeFor(page, "Colors").press("Home");
    await waitForFact(page, "pathCount", 2, "the cap is reversible, not sticky");
    expect(
      (await factsOf(page)).fills.sort().join("|"),
      "returning to Colors=2 reproduces the same two layers",
    ).toBe(atMin.fills.sort().join("|"));
  });

  test("Mode changes the quantization grid, not just the button state", async ({
    page,
  }) => {
    test.setTimeout(180_000);
    await openTool(page, FIXTURES.smallImage);

    const logoText = await exportedText(page);
    const logo = svgFacts(logoText);
    expect(logo.fills.length, "logo at default Colors=8 keeps 8 layers").toBe(8);

    await page.getByRole("button", { name: /^photo$/i }).click();
    await expect
      .poll(() => exportedText(page), {
        message: "photo mode re-quantizes the palette",
        timeout: 90_000,
      })
      .not.toBe(logoText);

    const photo = await factsOf(page);
    expect(photo.fills.length, "layer cap is Colors, in both modes").toBe(8);
    expect(
      photo.fills.sort().join("|"),
      "photo mode uses its own (finer) quantization grid",
    ).not.toBe(logo.fills.sort().join("|"));

    await page.getByRole("button", { name: /^logo$/i }).click();
    await expect
      .poll(() => exportedText(page), {
        message: "switching back reproduces the logo artifact byte for byte",
        timeout: 90_000,
      })
      .toBe(logoText);
  });

  test("Smoothing is the path-simplification tolerance", async ({ page }) => {
    test.setTimeout(180_000);
    await openTool(page, FIXTURES.smallImage);

    await rangeFor(page, "Smoothing").press("Home"); // 0 = keep the traced contour
    await waitForFact(page, "pathCount", 8, "smoothing 0 keeps all 8 layers");
    const raw = await factsOf(page);
    expect(raw.vertices, "unsmoothed geometry is vertex-rich").toBeGreaterThan(100);

    await rangeFor(page, "Smoothing").press("End"); // 10 = aggressive Douglas-Peucker
    await expect
      .poll(() => factsOf(page).then((f) => f.vertices), {
        message: "raising smoothing simplifies the paths",
        timeout: 90_000,
      })
      .toBeLessThan(raw.vertices);

    const smooth = await factsOf(page);
    expect(
      smooth.vertices,
      "the tolerance really collapses the geometry",
    ).toBeLessThan(Math.floor(raw.vertices / 2));
    expect(
      smooth.fills.sort().join("|"),
      "smoothing changes geometry only — the palette must not move",
    ).toBe(raw.fills.sort().join("|"));
    expect(smooth.pathCount).toBe(raw.pathCount);
  });

  // B14. Detail used to be decorative — EV-023 measured Detail 1 and Detail 10
  // exporting byte-identical files. It is now the tracer's contour-retention
  // floor (2^(11−detail) points; the slider defaults to 10 = the historical >2,
  // so the default artifact is what the tool always emitted). Every phase
  // below observes a real recomputation: the upload renders 8 paths at the
  // default, so waiting for 2 at Detail 1 cannot pass on a stale render (the
  // B15 vacuity trap).
  test("Detail is the tracer's contour-retention floor", async ({ page }) => {
    test.setTimeout(240_000);
    await openTool(page, FIXTURES.textImage); // default Detail 10 → 8 paths

    await rangeFor(page, "Detail").press("Home"); // 1 = floor 1024 points
    await waitForFact(page, "pathCount", 2, "Detail 1 prunes the small contours");
    await expect(
      readoutOf(page, "Detail"),
      "the field shows the value the artifact moved to",
    ).toHaveText("1");
    const coarseText = await exportedText(page);
    const coarse = svgFacts(coarseText);
    expect(coarse.vertices, "pruning removes real geometry, not one speck").toBeLessThan(
      4000,
    );

    await rangeFor(page, "Detail").press("End"); // 10 = the historical floor
    await waitForFact(
      page,
      "pathCount",
      8,
      "Detail 10 keeps every layer's contours — the slider is not decorative",
    );
    const fine = svgFacts(await exportedText(page));
    expect(fine.vertices).toBeGreaterThan(coarse.vertices);
    expect(
      fine.vertices,
      "the difference is meaningful, not noise",
    ).toBeGreaterThan(Math.floor(coarse.vertices * 1.5));

    // Reversible and deterministic, like the Colors cap test.
    await rangeFor(page, "Detail").press("Home");
    await expect
      .poll(() => exportedText(page), {
        message: "returning to Detail 1 reproduces the coarse artifact byte for byte",
        timeout: 90_000,
      })
      .toBe(coarseText);
  });

  test("Remove clears the artifact; an invalid file is rejected without bricking the tool", async ({
    page,
  }) => {
    test.setTimeout(180_000);
    const errors = trackErrors(page);
    await page.goto(appUrl("/svg-converter"));

    const downloadButton = page.getByRole("button", { name: /Download SVG/ });
    await expect(downloadButton, "export disabled with nothing loaded").toBeDisabled();

    await uploadImage(page, FIXTURES.invalidText);
    await expect(
      page.getByText(
        "Please select a valid image file.",
      ),
      "rejection is explained",
    ).toBeVisible();
    // D5: this page's banner used to be an iconless inline block; it is now the
    // shared ErrorBanner. Same text, plus the consolidation's one behavior
    // delta — the message is exposed as an alert region (unique on the page).
    await expect(
      page.getByRole("alert"),
      "the rejection is announced, not only painted",
    ).toHaveText(
      "Please select a valid image file.",
    );
    await expect(
      page.getByRole("img", { name: "Generated SVG preview" }),
      "no artifact from a rejected file",
    ).toHaveCount(0);
    await expect(downloadButton).toBeDisabled();

    // Still usable afterwards.
    await uploadImage(page, FIXTURES.smallImage);
    await expect(page.getByRole("img", { name: "Generated SVG preview" })).toBeVisible(
      { timeout: 120_000 },
    );
    await expect(
      page.getByRole("alert"),
      "the successful conversion cleared the rejection banner",
    ).toHaveCount(0);
    await expect(downloadButton).toBeEnabled();

    await page.getByRole("button", { name: "Remove" }).click();
    await expect(
      page.getByRole("img", { name: "Generated SVG preview" }),
      "remove drops the artifact",
    ).toHaveCount(0);
    await expect(page.getByText("Upload an image to see preview")).toBeVisible();
    await expect(downloadButton, "export disabled again").toBeDisabled();

    expect(realErrors(errors)).toEqual([]);
  });

  // B15. The Width/Height fields wrote their value straight into the document, so
  // an emptied field exported `width="0"` and a pasted `-5` exported `width="-5"`
  // — well-formed files that render nothing (measured preview raster 0x600), with
  // the Download button enabled. The contract now: no emitted document declares a
  // degenerate size; a refused axis falls back to the source dimension (128 for
  // this fixture), which is what an off `fitToWidthHeight` already emits, and
  // the "Output" readout reports the size the file really has.
  //
  // Each case primes the field to a *distinct legal* size first. Without that, a
  // poll waiting for the fallback passes trivially: conversion is debounced, so
  // the document still shows the previous render, and if that render already
  // equals the expected value the assertion never observes a recomputation. This
  // exact vacuity let a guard-removal mutant pass in 2.8s (.scratch/p33-m1-*).
  //
  // IN-01 batch 5 splits the four refusals in two, because the migrated field and
  // the converter's guard refuse different things (measured on the built app,
  // `.scratch/svg-b5-measure.log`): a draft that does not parse never reaches the
  // state, so the document keeps the size it already had; a number that *does*
  // parse but describes no pixels still travels into the state and is refused by
  // `usableSvgSize` there. Both arms refuse. Only the mechanism differs.
  const UNPARSEABLE: Array<[typed: string, box: string, why: string]> = [
    // The emptied field used to leave a `0` in the box, because `Number("")` went
    // into the state and the controlled input rendered it back. A pasted
    // non-finite is still blanked by the browser before the app can see it.
    ["", "", 'emptied field — Number("") is 0 never reaches the state now'],
    ["1e400", "", "pasted non-finite — the field sanitises it to empty"],
  ];
  const DEGENERATE: Array<[typed: string, box: string, why: string]> = [
    ["-5", "-5", "pasted negative (a typed one is eaten by input[type=number])"],
    ["5e-10", "5e-10", "sub-pixel length: positive, finite, still unrenderable"],
    // The route declares no lower bound, so a typed `0` is a value the *card*
    // commits and only the renderer refuses. This is the one arm that separates
    // "the fallback was deleted" from "a fallback was re-added under a different
    // number": a `value || 800` guard at the call site answers 800 here, while
    // both earlier rows still pass. The unit ledger cannot see that difference,
    // because its pin is a substring test and `Number(v) || 800` is not the
    // substring it looks for.
    ["0", "0", "typed zero — committed by the field, refused by the renderer"],
  ];
  test("a degenerate Width/Height never reaches the document", async ({
    page,
  }) => {
    test.setTimeout(300_000);
    const errors = trackErrors(page);
    await openTool(page, FIXTURES.smallImage);

    const base = await factsOf(page);
    expect(base.viewBox, "viewBox is the source canvas").toBe("0 0 128 128");
    expect([base.width, base.height], "both axes seed from the source").toEqual([
      "128",
      "128",
    ]);
    const widthField = numberField(page, "Width");
    const heightField = numberField(page, "Height");

    // "Nothing moves" is not a poll target — polling an unchanged value returns
    // on the first tick, so a recomputation that lands later is never seen. A
    // fixed settle window is the honest shape: the conversion is debounced 250 ms
    // plus two frames, and 3 s is well past that for this fixture (measured: the
    // primes below all land inside it), so a draft that *did* commit would show.
    // The battery checks the window rather than trusting it: the arm that puts
    // `Number(v)` back must fail here.
    for (const [index, [typed, box, why]] of UNPARSEABLE.entries()) {
      const marker = `${640 + index * 100}`;
      await widthField.fill(marker);
      await waitForFact(page, "width", marker, `${marker} reaches the document`);
      await widthField.fill(typed);
      await page.waitForTimeout(3_000);
      expect(
        (await factsOf(page)).width,
        `${why}: the document keeps the last committed size`,
      ).toBe(marker);
      expect(
        await widthField.inputValue(),
        `${why}: the box is not rewritten to a derived number`,
      ).toBe(box);
    }

    for (const [index, [typed, box, why]] of DEGENERATE.entries()) {
      const marker = `${840 + index * 100}`;
      await widthField.fill(marker);
      await waitForFact(page, "width", marker, `${marker} reaches the document`);
      await widthField.fill(typed);
      await waitForFact(page, "width", "128", `${why} falls back to the source`);
      // `box` is what the field reports, measured on the committed build: the app
      // leaves the typing alone, and where it differs from `typed` the *browser*
      // sanitised it before the app saw a change event.
      expect(
        await widthField.inputValue(),
        `${why}: the field is not rewritten by the guard`,
      ).toBe(box);
    }

    // The other axis, independently: a guard that only covers width fails here, and
    // a fallback that spills into its neighbour fails on the width assertions.
    await widthField.fill("640");
    await waitForFact(page, "width", "640", "width recovers after the refusals");
    await heightField.fill("720");
    await waitForFact(page, "height", "720", "marker height reaches the document");
    expect((await factsOf(page)).width, "the axes do not interfere").toBe("640");
    await heightField.fill("-5");
    await waitForFact(page, "height", "128", "pasted negative height is refused");
    expect((await factsOf(page)).width, "height's fallback leaves width alone").toBe(
      "640",
    );

    // A size that merely looks odd stays legal — the guard refuses degenerate, not
    // unusual (measured: 300.7 rasterises at 301x600).
    await widthField.fill("300.7");
    await waitForFact(page, "width", "300.7", "fractional size is kept verbatim");
    expect((await factsOf(page)).height).toBe("128");

    // What the export panel promises matches what the file will say.
    await expect(
      page.getByText("300.7×128", { exact: true }),
      "the Output readout reports the declared size",
    ).toBeVisible();

    const guarded = await factsOf(page);
    const [download] = await Promise.all([
      page.waitForEvent("download", { timeout: 60_000 }),
      page.getByRole("button", { name: /Download SVG/ }).click(),
    ]);
    const filePath = await download.path();
    expect(filePath, "download persisted").not.toBeNull();
    const onDisk = svgFacts(fs.readFileSync(filePath!, "utf8"));
    expect(onDisk.root, "the file says what the preview says").toBe(guarded.root);
    expect([onDisk.width, onDisk.height], "no degenerate size reaches the user").toEqual(
      ["300.7", "128"],
    );

    expect(realErrors(errors)).toEqual([]);
  });

  /**
   * PG-39 measured this route at **102–111 ms of open-but-stale** — the widest window
   * of the six, because the debounce is 250 ms. `disabled: !svgOutput` reads the
   * *emitted string*, and during that window the string is the previous document; the
   * card already OR-ed `isProcessing` into its own expression, which proves the gate
   * was never the missing half — the flag was raised *inside* the timer, so it said
   * nothing about the window. Dropping Colors to its floor is the change with the
   * loudest artifact, two layers instead of the default eight, so the file the
   * reopened gate hands over can be checked against the document it replaced.
   */
  test("the gate closes for the debounce, and the next file has the new layer count", async ({
    page,
  }) => {
    test.setTimeout(180_000);
    const errors = trackErrors(page);
    await openTool(page, FIXTURES.smallImage);

    // The card renames this button to `Converting...` while the flag is up, which is
    // the state under test, so one locator has to name it in both states.
    const exportButton = page.getByRole("button", {
      name: /Download SVG|Converting/,
    });
    const atDefault = await factsOf(page);
    expect(
      atDefault.pathCount,
      "the default page emits more than the floor's two layers",
    ).toBeGreaterThan(2);

    await expectRepaintGate(
      exportButton,
      () => rangeFor(page, "Colors").press("Home"),
      "/svg-converter colors",
    );

    const [download] = await Promise.all([
      page.waitForEvent("download", { timeout: 60_000 }),
      exportButton.click(),
    ]);
    const onDisk = svgFacts(fs.readFileSync((await download.path())!, "utf8"));
    expect(
      onDisk.pathCount,
      "the reopened gate hands over the two-layer document the slider now promises",
    ).toBe(2);

    expect(realErrors(errors)).toEqual([]);
  });
});
