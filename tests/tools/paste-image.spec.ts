import { readFileSync } from "node:fs";

import { expect, test, type Page } from "@playwright/test";

import { appUrl, FIXTURES, realErrors, trackErrors } from "../helpers/app";

/**
 * PG-06 — paste an image in.
 *
 * The product read the clipboard nowhere before this phase: `onPaste` and
 * `clipboardData` were 0 hits in `src`, while 22 routes asked the user for a
 * file. The census here is one arm per intake route, because "the door exists"
 * is a per-route claim and a grep over 24 call sites proves only the source text.
 *
 * What the dispatch does and does not exercise, stated honestly: it builds the
 * browser's own `DataTransfer` and `ClipboardEvent`, attaches the payload with
 * `Object.defineProperty` (Chromium ignores `clipboardData` in the constructor's
 * init dictionary) and dispatches it from the focused element, so it reaches the
 * window listener the way a real Ctrl+V does. What no synthetic event carries is
 * the *system* clipboard — the OS paste chain, including any permission prompt a
 * real paste may raise, stays outside this file. Everything after the payload is
 * read is the app's own path: validation, size cap, data-URL decode.
 */

const PNG_BASE64 = readFileSync(FIXTURES.smallImage).toString("base64");
const TXT_BASE64 = readFileSync(FIXTURES.invalidText).toString("base64");

/** The 37 routes whose primary intake opened the door, by registry path. */
const PASTE_ROUTES = [
  "/advanced-cropper",
  "/app-icon-generator",
  "/background-blur",
  "/background-remover",
  "/before-after-combiner",
  "/color-palette-extractor",
  "/color-picker",
  "/color-splash",
  "/duotone-creator",
  "/face-blur",
  "/gif-maker",
  "/ico-converter",
  "/image-adjust",
  "/image-compressor",
  "/image-diff-checker",
  "/image-histogram",
  "/image-splitter",
  "/image-to-ansi-art",
  "/image-to-ascii",
  "/image-to-emoji-mosaic",
  "/image-to-line-art",
  "/image-to-pixel",
  "/image-upscaler",
  "/lowres-generator",
  "/meme-generator",
  "/metadata-viewer",
  "/ocr-reader",
  "/passport-photo-maker",
  "/photo-filters",
  "/pokemon-card-creator",
  "/qr-code-studio",
  "/redact-brush",
  "/screenshot-beautifier",
  "/statistic-frame-creator",
  "/svg-converter",
  "/wasted-creator",
  "/watermark-tool",
];

type Payload = { name: string; mimeType: string; base64: string };

const PNG: Payload = {
  name: "pasted.png",
  mimeType: "image/png",
  base64: PNG_BASE64,
};

const NOT_AN_IMAGE: Payload = {
  name: "notes.txt",
  mimeType: "text/plain",
  base64: TXT_BASE64,
};

type PasteOutcome = { prevented: boolean; target: string; carried: number };

/**
 * Dispatch a paste as the focused element would, and report what the event
 * itself says. `prevented` is the signal a census can use across 22 different
 * feature UIs: it is true exactly when a mounted handler read the payload and
 * took it — and false when the handler deliberately left the event to the field
 * the user is typing in, or to a page that has no door at all.
 */
async function dispatchPaste(
  page: Page,
  payload: Payload,
): Promise<PasteOutcome> {
  return page.evaluate((file) => {
    const bytes = Uint8Array.from(atob(file.base64), (char) =>
      char.charCodeAt(0),
    );
    const transfer = new DataTransfer();
    transfer.items.add(new File([bytes], file.name, { type: file.mimeType }));
    const event = new ClipboardEvent("paste", {
      bubbles: true,
      cancelable: true,
    });
    Object.defineProperty(event, "clipboardData", { value: transfer });
    const from = document.activeElement ?? document.body;
    from.dispatchEvent(event);
    return {
      prevented: event.defaultPrevented,
      target: from instanceof HTMLElement ? from.tagName : "WINDOW",
      carried: transfer.files.length,
    };
  }, payload);
}

/**
 * Paste `payload` from whatever the page has focused, once the route has
 * actually mounted its intake.
 */
async function pasteFile(page: Page, payload: Payload): Promise<PasteOutcome> {
  // Every one of these routes owns a hidden picker, and the component that
  // renders it is the one that mounts the paste listener. `goto` resolves at
  // "load", which is before the lazily imported feature chunk has mounted — so
  // dispatching without this wait is a green suite on the wrong claim: the
  // event goes unread and nothing about the app has been observed.
  await expect(
    page.locator('input[type="file"]').first(),
    "the route's intake has mounted",
  ).toBeAttached({ timeout: 30_000 });
  return dispatchPaste(page, payload);
}

for (const route of PASTE_ROUTES) {
  test(`the door is open at ${route}`, async ({ page }) => {
    const errors = trackErrors(page);
    await page.goto(appUrl(route));

    const outcome = await pasteFile(page, PNG);

    expect(outcome.carried, "the DataTransfer really held the file").toBe(1);
    expect(
      outcome.prevented,
      `${route} mounted a paste handler and took the file`,
    ).toBe(true);
    expect(realErrors(errors), "no page error from the paste path").toEqual([]);
  });
}

test.describe("paste intake", () => {
  test("a pasted image is decoded and converted, not merely named", async ({
    page,
  }) => {
    test.setTimeout(180_000);
    const errors = trackErrors(page);
    await page.goto(appUrl("/image-to-ascii"));

    expect((await pasteFile(page, PNG)).prevented, "the paste was taken").toBe(
      true,
    );

    // The export unlocks only when a rendering exists, which needs the bytes to
    // have been read and decoded: a filename alone cannot reach this state.
    await expect(
      page.getByRole("button", { name: "Download TXT", exact: true }),
      "the pasted image reached the converter",
    ).toBeEnabled({ timeout: 90_000 });
    await expect(page.locator("pre"), "one terminal viewport").toHaveCount(1);
    expect(
      (await page.locator("pre").textContent())?.length,
      "a real rendering, not a stub",
    ).toBeGreaterThan(100);

    expect(realErrors(errors)).toEqual([]);
  });

  test("one paste fills one intake, and it is the primary", async ({ page }) => {
    const errors = trackErrors(page);
    await page.goto(appUrl("/meme-generator"));

    // No layers panel yet: the editor appears with the template.
    await expect(page.getByText(/^\d+ total$/)).toHaveCount(0);

    expect((await pasteFile(page, PNG)).prevented, "the paste was taken").toBe(
      true,
    );

    await expect(
      page.locator("img[src^='data:image/png']"),
      "the template is the pasted bytes",
    ).toHaveCount(1);
    await expect(
      page.getByRole("alert"),
      "nothing was rejected on the way in",
    ).toHaveCount(0);

    // `meme-generator` has a second intake — the extra image layer — that is
    // deliberately picker-only, so one Ctrl+V cannot arrive as one template and
    // one layer. The panel mounts with the template, and it mounts empty.
    await expect(
      page.getByText("0 total"),
      "the layer intake saw nothing",
    ).toBeVisible();

    expect(realErrors(errors)).toEqual([]);
  });

  test("a paste the intake must refuse reads as the intake's own sentence", async ({
    page,
  }) => {
    const errors = trackErrors(page);
    await page.goto(appUrl("/meme-generator"));

    expect(
      (await pasteFile(page, NOT_AN_IMAGE)).prevented,
      "a non-image is still a file, so the door takes it and the validator refuses it",
    ).toBe(true);

    await expect(
      page.getByRole("alert"),
      "the rejection names the template picker, not the layer picker",
    ).toContainText(
      "Please select a valid image file for the template.",
    );

    expect(realErrors(errors)).toEqual([]);
  });

  test("a field the user is typing in keeps its own Ctrl+V", async ({
    page,
  }) => {
    const errors = trackErrors(page);
    await page.goto(appUrl("/svg-converter"));

    const width = page.getByLabel("Width", { exact: true });
    await width.fill("640");

    // The contrast is the claim. With the field focused the same route refuses
    // the paste; with nothing focused it takes it. Without the second half this
    // arm would also pass on a page where no listener is mounted at all.
    await width.focus();
    const outcome = await pasteFile(page, PNG);

    expect(outcome.target, "the paste came from the focused field").toBe(
      "INPUT",
    );
    expect(
      outcome.prevented,
      "the intake left the event alone — Ctrl+V in a field is not an upload",
    ).toBe(false);
    await expect(width, "the field still holds what was typed").toHaveValue(
      "640",
    );

    await width.evaluate((node) => node.blur());
    expect(
      (await pasteFile(page, PNG)).prevented,
      "the same paste, with nothing focused, is an upload",
    ).toBe(true);

    expect(realErrors(errors)).toEqual([]);
  });

  test("leaving the tool takes the door with it", async ({ page }) => {
    const errors = trackErrors(page);
    await page.goto(appUrl("/svg-converter"));

    expect(
      (await pasteFile(page, PNG)).prevented,
      "the mounted intake takes the paste",
    ).toBe(true);

    // Client-side navigation, not a reload: only an unmount can show whether the
    // effect gave its window listener back. A full page load would pass on a hook
    // that never cleans up at all.
    await page
      .getByRole("banner")
      .getByRole("link", { name: "cimagen", exact: true })
      .click();
    await expect(
      page.locator('input[type="file"]'),
      "the intake has unmounted",
    ).toHaveCount(0);

    expect(
      (await dispatchPaste(page, PNG)).prevented,
      "with no intake mounted there is no door on the page",
    ).toBe(false);

    expect(realErrors(errors), "an unmounted intake does not throw").toEqual(
      [],
    );
  });
});
