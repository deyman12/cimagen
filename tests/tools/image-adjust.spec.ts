import { expect, test, type Page } from "@playwright/test";
import fs from "node:fs";
import { appUrl, realErrors, trackErrors } from "../helpers/app";
import { uploadFile } from "../helpers/upload";
import { expectDownload } from "../helpers/downloads";
import {
  PROBE_COLORS,
  PROBE_HALF,
  PROBE_SIZE,
  probeColorIndex,
  probeFixture,
} from "../fixtures/imageFormatFixtures";

/**
 * EX-03 — the per-tool contract for `/image-adjust`, observed at its own surface.
 *
 * `tests/unit/tone-pass.test.ts` proves the arithmetic of the tone chain, but it
 * runs in `environment: "node"` and has no canvas at all. It cannot see whether a
 * slider reaches the pixels, whether the preview and the downloaded file are the
 * same frame, or whether a transparent PNG survives `getImageData`. Those are the
 * claims this page makes — one pass, one owner, the preview derived from the
 * result — and they are only falsifiable where a browser does the decoding.
 *
 * The picture is `buildProbePng()`: four known colours in four known quadrants,
 * so "the tone did nothing" and "the tone did what the slider promised" are
 * measurements rather than impressions. A grey or black-on-white fixture can make
 * neither claim, and that exact weakness let a transposed hue row survive an
 * earlier draft of the pass (`tonePass.ts` records the lesson).
 *
 * The expected pixels below are written from the CSS filter definitions this pass
 * claims to implement — a diagonal gain, `brightness()`, `contrast()`, `saturate()`
 * and the SVG `hueRotate` table, clamped after each one — with a one-level slack
 * for the rounding the canvas itself applies. Two of them are the whole reason for
 * the design: `saturate(0)` after a clamped `brightness(200)` is 146, 101 and 255
 * in that order, and 189, 101 and 255 if the clamp is deferred past the multiply,
 * and `hue-rotate(180deg)` turns the red quadrant teal, not green.
 */

const QUADRANT_CENTRES: Array<readonly [number, number]> = [
  [PROBE_HALF / 2, PROBE_HALF / 2],
  [PROBE_HALF + PROBE_HALF / 2, PROBE_HALF / 2],
  [PROBE_HALF / 2, PROBE_HALF + PROBE_HALF / 2],
  [PROBE_HALF + PROBE_HALF / 2, PROBE_HALF + PROBE_HALF / 2],
];

/**
 * The quadrant centres plus the seams. A boundary pixel is where an off-by-one
 * offset or an accidental resample shows up, and the export claim is only worth
 * making over the whole picture.
 */
const SAMPLE_POINTS: Array<readonly [number, number]> = [
  ...QUADRANT_CENTRES,
  [0, 0],
  [PROBE_SIZE - 1, PROBE_SIZE - 1],
  [PROBE_HALF - 1, PROBE_HALF],
  [PROBE_HALF, PROBE_HALF - 1],
];

/** The pass's own clamp, restated here so an expectation is arithmetic, not a magic number. */
const clamp255 = (value: number): number =>
  value <= 0 ? 0 : value >= 255 ? 255 : Math.round(value);

/** The MutationObserver the D1 floor and the announce census use (see `reports/88`). */
const RECORDER_SCRIPT = `
  (() => {
    const texts = (window.__announcements = []);
    const attach = () => {
      const region = document.querySelector('[role="status"]');
      if (!region) { requestAnimationFrame(attach); return; }
      texts.push(region.textContent || "");
      new MutationObserver(() => texts.push(region.textContent || ""))
        .observe(region, { childList: true, characterData: true, subtree: true });
    };
    attach();
  })();
`;

function announced(page: Page): Promise<string[]> {
  return page.evaluate(
    () => (window as unknown as { __announcements: string[] }).__announcements,
  );
}

async function openAdjust(page: Page): Promise<void> {
  await page.goto(appUrl("/image-adjust"), { waitUntil: "domcontentloaded" });
  await expect
    .poll(
      () => page.locator("main").evaluate((el) => el.textContent?.trim().length ?? 0),
      { message: "image-adjust rendered", timeout: 20_000 },
    )
    .toBeGreaterThan(40);
}

const slider = (page: Page, name: string) => page.getByLabel(name, { exact: true });
const exportButton = (page: Page, label: string) =>
  page.getByRole("button", { name: label, exact: true });

/** The one canvas on the page: the preview the user is looking at. */
function readPreview(
  page: Page,
  points: ReadonlyArray<readonly [number, number]>,
): Promise<Array<[number, number, number, number]>> {
  return page.evaluate((pts) => {
    const canvas = document.querySelector("main canvas");
    if (!(canvas instanceof HTMLCanvasElement)) {
      throw new Error("the preview canvas is not on the page");
    }
    const context = canvas.getContext("2d");
    if (!context) throw new Error("the preview canvas has no 2d context");
    return pts.map(
      ([x, y]) =>
        Array.from(context.getImageData(x, y, 1, 1).data) as [
          number,
          number,
          number,
          number,
        ],
    );
  }, points as Array<[number, number]>);
}

/**
 * The same bytes decoded by the browser itself, off-DOM and untouched by the app:
 * the reference the preview is compared against, so a difference belongs to the
 * tool and not to the decoder.
 */
function readFilePixels(
  page: Page,
  bytes: Uint8Array,
  mimeType: string,
  points: ReadonlyArray<readonly [number, number]>,
): Promise<Array<[number, number, number, number]>> {
  return page.evaluate(
    async ({ base64, mime, pts }) => {
      const blob = await (await fetch(`data:${mime};base64,${base64}`)).blob();
      const bitmap = await createImageBitmap(blob);
      const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
      const context = canvas.getContext("2d");
      if (!context) throw new Error("no 2d context for the reference decode");
      context.drawImage(bitmap, 0, 0);
      return pts.map(
        ([x, y]) =>
          Array.from(context.getImageData(x, y, 1, 1).data) as [
            number,
            number,
            number,
            number,
          ],
      );
    },
    {
      base64: Buffer.from(bytes).toString("base64"),
      mime: mimeType,
      pts: points as Array<[number, number]>,
    },
  );
}

function hexToRgb(hex: string): [number, number, number] {
  return [
    Number.parseInt(hex.slice(1, 3), 16),
    Number.parseInt(hex.slice(3, 5), 16),
    Number.parseInt(hex.slice(5, 7), 16),
  ];
}

/** The colour the named quadrant of the probe is built from. */
function quadrantHex(point: readonly [number, number]): string {
  return PROBE_COLORS[probeColorIndex(point[0], point[1])]!;
}

/**
 * One slider to an extreme, then the settled frame. `Ready` is the page's only
 * handle on a pass that costs under a millisecond at 22x22, so this waits for the
 * tool rather than for a timer.
 */
async function moveAndSettle(
  page: Page,
  name: string,
  extreme: "Home" | "End",
): Promise<void> {
  await slider(page, name).press(extreme);
  await expect(
    page.getByText("Ready", { exact: true }),
    `${name} ${extreme} settled`,
  ).toBeVisible({ timeout: 30_000 });
}

async function resetTone(page: Page): Promise<void> {
  const reset = page.getByRole("button", { name: "Reset", exact: true });
  await expect(reset, "a dirty panel offers the way back").toBeEnabled();
  await reset.click();
  await expect(page.getByText("Neutral", { exact: true }).first()).toBeVisible();
  await expect(page.getByText("Ready", { exact: true })).toBeVisible({
    timeout: 30_000,
  });
}

/**
 * A transparent PNG, encoded by the browser. No committed fixture carries alpha —
 * `small-image.png` is colour-type 6 but opaque everywhere, the rest are type 2 —
 * and "the pass leaves alpha alone" needs a pixel that is genuinely transparent.
 */
async function transparentPng(page: Page): Promise<Uint8Array> {
  const dataUrl = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 64;
    canvas.height = 64;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("no 2d context");
    context.fillStyle = "#e63946";
    context.fillRect(0, 0, 64, 64);
    context.clearRect(8, 8, 32, 32);
    return canvas.toDataURL("image/png");
  });
  return Buffer.from(dataUrl.split(",")[1] ?? "", "base64");
}

/**
 * A 12 MP PNG whose encode is small because it is four flat bands, while its
 * decode and its pass cost what a phone photo costs. This is the only way to
 * *watch* the busy state instead of recording it after the fact: at 22x22 the
 * whole pass is under a millisecond.
 */
async function largePng(page: Page): Promise<Uint8Array> {
  const dataUrl = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 4000;
    canvas.height = 3000;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("no 2d context");
    const bands = ["#e63946", "#457b9d", "#1d3557", "#f1faee"];
    const height = 3000 / bands.length;
    for (let index = 0; index < bands.length; index += 1) {
      context.fillStyle = bands[index]!;
      context.fillRect(0, height * index, 4000, height);
    }
    return canvas.toDataURL("image/png");
  });
  return Buffer.from(dataUrl.split(",")[1] ?? "", "base64");
}

test.describe("image-adjust: the tone surface", () => {
  test("an empty page promises three formats and refuses export", async ({
    page,
  }) => {
    const errors = trackErrors(page);
    await openAdjust(page);

    await expect(
      page.getByText("PNG, JPG, WebP supported (max 20 MB)"),
      "the dropzone states the intake's own boundary",
    ).toBeVisible();
    await expect(page.locator("main canvas")).toHaveCount(0);

    for (const label of ["PNG", "JPG", "WEBP"]) {
      await expect(
        exportButton(page, label),
        `${label} disabled at rest`,
      ).toBeDisabled();
    }
    await expect(
      page.getByText("Upload an image to enable export."),
      "the reason is said, not only implied by a grey button",
    ).toBeVisible();
    await expect(page.getByText("Waiting", { exact: true })).toBeVisible();
    // The Tone cell and the temperature readout both say it at rest.
    await expect(page.getByText("Neutral", { exact: true }).first()).toBeVisible();
    expect(realErrors(errors)).toEqual([]);
  });

  test("a loaded image is the preview exactly: no pass, no second copy", async ({
    page,
  }) => {
    test.setTimeout(120_000);
    const errors = trackErrors(page);
    await openAdjust(page);
    const probe = probeFixture("png");
    await uploadFile(page, probe);

    await expect(page.locator("main canvas")).toHaveCount(1);
    await expect(
      page.getByText(`${PROBE_SIZE} x ${PROBE_SIZE}`, { exact: true }).first(),
      "the size chip and the Output cell report the decoded canvas",
    ).toBeVisible();
    await expect(page.getByText("Ready", { exact: true })).toBeVisible();

    const size = await page
      .locator("main canvas")
      .evaluate((el) => [
        (el as HTMLCanvasElement).width,
        (el as HTMLCanvasElement).height,
      ]);
    expect(size, "the preview canvas is the image's own size").toEqual([
      PROBE_SIZE,
      PROBE_SIZE,
    ]);

    // Every slider at its default is the identity, so the neutral chain is empty
    // and the result *is* the source: each quadrant is the byte the file carries.
    const [preview, source] = await Promise.all([
      readPreview(page, QUADRANT_CENTRES),
      readFilePixels(page, probe.buffer, probe.mimeType, QUADRANT_CENTRES),
    ]);
    preview.forEach((pixel, index) => {
      expect(pixel, `quadrant ${index} at neutral`).toEqual(source[index]);
      const hex = quadrantHex(QUADRANT_CENTRES[index]!);
      const [r, g, b] = hexToRgb(hex);
      expect(Math.abs(pixel[0] - r), `quadrant ${index} red vs ${hex}`).toBeLessThanOrEqual(1);
      expect(Math.abs(pixel[1] - g), `quadrant ${index} green vs ${hex}`).toBeLessThanOrEqual(1);
      expect(Math.abs(pixel[2] - b), `quadrant ${index} blue vs ${hex}`).toBeLessThanOrEqual(1);
      expect(pixel[3], `quadrant ${index} alpha`).toBe(255);
    });
    expect(realErrors(errors)).toEqual([]);
  });

  test("a settled slider reaches the pixels the renderer would produce", async ({
    page,
  }) => {
    test.setTimeout(180_000);
    const errors = trackErrors(page);
    await openAdjust(page);
    await uploadFile(page, probeFixture("png"));
    await expect(page.getByText("Ready", { exact: true })).toBeVisible({
      timeout: 30_000,
    });

    // saturate(0) on top of brightness(200): the chain clamps the doubled channel
    // to 255 before mixing, so the red quadrant is 146,146,146 and the blue-black
    // one 101,101,101. Deferring that clamp to the end of the multiply would give
    // 189 and 255 instead — a different colour behaviour, and the one measured
    // against `ctx.filter` in `tonePass.ts` and refused.
    await moveAndSettle(page, "Brightness", "End");
    await moveAndSettle(page, "Saturation", "Home");
    const clamped = await readPreview(page, QUADRANT_CENTRES);
    const [red, , dark] = clamped;
    expect(red!.slice(0, 3), "red quadrant: clamped, then desaturated").toEqual([
      146, 146, 146,
    ]);
    expect(dark!.slice(0, 3), "blue-black quadrant: clamped, then desaturated").toEqual([
      101, 101, 101,
    ]);
    for (const [index, pixel] of clamped.entries()) {
      expect(
        pixel.slice(0, 3),
        `quadrant ${index} is greyscale`,
      ).toEqual([pixel[0], pixel[0], pixel[0]]);
    }

    await resetTone(page);

    // hue-rotate(180deg) on the red quadrant: the SVG table gives teal
    // (0,132,119). A transposed sine row — the bug this design actually shipped in
    // draft — reads green here, and a greyscale fixture cannot see either.
    await moveAndSettle(page, "Hue", "End");
    const rotated = await readPreview(page, QUADRANT_CENTRES);
    expect(rotated[0]!.slice(0, 3), "red quadrant through hue 180").toEqual([
      0, 132, 119,
    ]);
    expect(
      Math.max(...rotated[0]!.slice(0, 3)) - Math.min(...rotated[0]!.slice(0, 3)),
      "and it is still a colour, not a tint",
    ).toBeGreaterThan(0);
    expect(realErrors(errors)).toEqual([]);
  });

  test("white balance trades red for blue", async ({ page }) => {
    test.setTimeout(120_000);
    const errors = trackErrors(page);
    await openAdjust(page);
    const probe = probeFixture("png");
    await uploadFile(page, probe);
    await expect(page.getByText("Ready", { exact: true })).toBeVisible({
      timeout: 30_000,
    });

    await moveAndSettle(page, "Temperature", "End");
    await expect(page.getByText("Warm +100", { exact: true })).toBeVisible();

    // The warmest setting the page offers is a red gain against a blue one, with
    // green as the control. Nothing else on the page is asymmetric like that, and
    // the arithmetic runs on the browser's own decode rather than on the hex the
    // quadrants were built from, so the two cannot disagree about the input.
    const warmed = await readPreview(page, QUADRANT_CENTRES);
    const source = await readFilePixels(page, probe.buffer, probe.mimeType, QUADRANT_CENTRES);
    for (let index = 0; index < warmed.length; index += 1) {
      const [r, g, b] = source[index]!;
      expect(warmed[index]![0], `quadrant ${index} red gains`).toBe(clamp255(r * 1.25));
      expect(warmed[index]![1], `quadrant ${index} green is the control`).toBe(g);
      expect(warmed[index]![2], `quadrant ${index} blue loses`).toBe(clamp255(b * 0.75));
    }
    expect(realErrors(errors)).toEqual([]);
  });

  test("a transparent PNG stays transparent through the pass", async ({ page }) => {
    test.setTimeout(120_000);
    const errors = trackErrors(page);
    await openAdjust(page);
    await uploadFile(page, {
      name: "alpha-hole.png",
      mimeType: "image/png",
      buffer: await transparentPng(page),
    });
    await expect(page.getByText("Ready", { exact: true })).toBeVisible({
      timeout: 30_000,
    });

    const points: Array<readonly [number, number]> = [
      [24, 24], // inside the cleared rectangle
      [56, 56], // outside it
    ];
    const before = await readPreview(page, points);
    expect(
      before[0]![3],
      "the uploaded file really has a transparent pixel",
    ).toBe(0);
    expect(before[1]![3], "and an opaque one").toBe(255);

    // Contrast is the one control with an offset term, so it is the one that
    // could repaint an invisible pixel. The maths may move RGB; alpha is not in
    // the loop at all.
    await moveAndSettle(page, "Contrast", "End");

    const after = await readPreview(page, points);
    expect(after[0]![3], "transparent survives a contrast pass").toBe(0);
    expect(after[1]![3], "opaque survives it too").toBe(255);
    expect(after[1]!.slice(0, 3), "and the visible pixels did move").not.toEqual(
      before[1]!.slice(0, 3),
    );
    expect(realErrors(errors)).toEqual([]);
  });

  test("the downloaded file is the frame the preview showed", async ({ page }) => {
    test.setTimeout(180_000);
    const errors = trackErrors(page);
    await openAdjust(page);
    const probe = probeFixture("png");
    await uploadFile(page, probe);
    await expect(page.getByText("Ready", { exact: true })).toBeVisible({
      timeout: 30_000,
    });

    await moveAndSettle(page, "Temperature", "End");
    await moveAndSettle(page, "Brightness", "End");
    const onScreen = await readPreview(page, SAMPLE_POINTS);

    const download = await expectDownload(page, () =>
      exportButton(page, "PNG").click(),
    );
    const path = await download.path();
    expect(path, "the download reached disk").not.toBeNull();
    const bytes = new Uint8Array(fs.readFileSync(path!));

    // One pass, one owner: the file is encoded from the canvas the user has been
    // looking at, so it is that frame byte for byte — not a second code path that
    // merely agrees most of the time.
    const inFile = await readFilePixels(page, bytes, "image/png", SAMPLE_POINTS);
    for (let index = 0; index < onScreen.length; index += 1) {
      expect(
        inFile[index],
        `(${SAMPLE_POINTS[index]![0]},${SAMPLE_POINTS[index]![1]}): preview ${JSON.stringify(
          onScreen[index],
        )} vs file ${JSON.stringify(inFile[index])}`,
      ).toEqual(onScreen[index]);
    }
    // And it is the toned frame, not a re-encode of the file that went in.
    const source = await readFilePixels(page, probe.buffer, probe.mimeType, [
      QUADRANT_CENTRES[0]!,
    ]);
    expect(
      inFile[0],
      `the export is not a copy of the source (${JSON.stringify(source[0])})`,
    ).not.toEqual(source[0]);
    expect(realErrors(errors)).toEqual([]);
  });

  test("a twelve-megapixel pass says so, and export unlocks on the settled frame", async ({
    page,
  }) => {
    test.setTimeout(240_000);
    const errors = trackErrors(page);
    await page.addInitScript(RECORDER_SCRIPT);
    await openAdjust(page);
    await uploadFile(page, {
      name: "twelve-mp.png",
      mimeType: "image/png",
      buffer: await largePng(page),
    });
    await expect(page.getByText("Ready", { exact: true })).toBeVisible({
      timeout: 120_000,
    });
    await expect(exportButton(page, "PNG")).toBeEnabled();

    // The preview is the toned image scaled down, never the source scaled down
    // and then toned, so a 12 MP picture shows up at the preview's own size and
    // the coordinates a user sees are in that space.
    const canvasSize = await page
      .locator("main canvas")
      .evaluate((el) => [
        (el as HTMLCanvasElement).width,
        (el as HTMLCanvasElement).height,
      ]);
    expect(canvasSize, "the preview canvas is a 1600-side derivation").toEqual([
      1600, 1200,
    ]);
    await expect(
      page.getByText("4000 x 3000", { exact: true }).first(),
      "while the Output cell and the chip still report the picture that exports",
    ).toBeVisible();

    // Three sliders in one settle: the pass that finally runs is the newest
    // chain, and the busy window is the ~430 ms five-step cost this tool accepted
    // on purpose rather than the 120 ms the clamp-once matrix would have cost.
    const darkBand: Array<readonly [number, number]> = [[800, 640]];
    const before = await readPreview(page, darkBand);
    expect(
      before[0]!.slice(0, 3),
      "the sampled point is the blue-black band, not empty canvas",
    ).not.toEqual([0, 0, 0]);
    await slider(page, "Temperature").press("End");
    await slider(page, "Saturation").press("Home");
    await slider(page, "Brightness").press("End");

    // The busy state is the product's promise, and at 12 MP it lasts long enough
    // to be observed rather than recorded after the fact.
    await expect(
      page.getByRole("button", { name: "Adjusting...", exact: true }),
      "all three export buttons say the one busy word",
    ).toHaveCount(3);
    await expect(
      page.getByText(
        "Applying the tone. Export unlocks on the frame the preview shows.",
      ),
    ).toBeVisible();

    await expect(page.getByText("Ready", { exact: true })).toBeVisible({
      timeout: 120_000,
    });
    await expect(exportButton(page, "PNG")).toBeEnabled();

    // A stale frame would still be colourful: saturation is the control that
    // cannot be missed, and it is in the chain the last settle committed.
    const after = await readPreview(page, darkBand);
    expect(
      after[0]!.slice(0, 3),
      `the 12 MP pass landed on ${JSON.stringify(before[0])}`,
    ).not.toEqual(before[0]!.slice(0, 3));
    expect(after[0]![0], "and the newest chain ran, not an earlier one").toBe(
      after[0]![1],
    );

    const texts = await announced(page);
    expect(
      texts.some((text) => text.includes("Processing...")),
      `the pass announced itself; region held ${JSON.stringify(texts)}`,
    ).toBe(true);
    // The closer is deliberately late: `useAnnounceStatus` waits out a 600 ms
    // settle so a burst of slider nudges speaks one sentence, not twenty-four.
    await expect
      .poll(async () =>
        (await announced(page)).some((text) => text.includes("Processing complete.")),
      )
      .toBe(true);
    expect(realErrors(errors)).toEqual([]);
  });

  test("reset returns the page to the picture it started with", async ({ page }) => {
    test.setTimeout(120_000);
    const errors = trackErrors(page);
    await openAdjust(page);
    const probe = probeFixture("png");
    await uploadFile(page, probe);
    await expect(page.getByText("Ready", { exact: true })).toBeVisible({
      timeout: 30_000,
    });

    await slider(page, "Saturation").press("Home");
    await slider(page, "Contrast").press("End");
    await expect(
      page.getByText(/Contrast 200 %/),
      "the Tone cell lists both moves",
    ).toBeVisible();

    await resetTone(page);
    await expect(slider(page, "Saturation")).toHaveValue(String(100));
    await expect(slider(page, "Contrast")).toHaveValue(String(100));
    await expect(
      page.getByRole("button", { name: "Reset", exact: true }),
      "reset is spent once the panel is clean",
    ).toBeDisabled();

    const [pixels, source] = await Promise.all([
      readPreview(page, QUADRANT_CENTRES),
      readFilePixels(page, probe.buffer, probe.mimeType, QUADRANT_CENTRES),
    ]);
    expect(pixels, "reset is the source picture again").toEqual(source);
    expect(realErrors(errors)).toEqual([]);
  });

  test("remove-image returns the page to its empty promise", async ({ page }) => {
    test.setTimeout(120_000);
    const errors = trackErrors(page);
    await openAdjust(page);
    await uploadFile(page, probeFixture("png"));
    await expect(page.getByText("Ready", { exact: true })).toBeVisible({
      timeout: 30_000,
    });
    await expect(exportButton(page, "PNG")).toBeEnabled();

    await page.getByRole("button", { name: "Remove", exact: true }).click();
    await expect(page.locator("main canvas")).toHaveCount(0);
    await expect(exportButton(page, "PNG")).toBeDisabled();
    await expect(page.getByText("Waiting", { exact: true })).toBeVisible();
    expect(realErrors(errors)).toEqual([]);
  });
});
