import { expect, test, type Page } from "@playwright/test";
import { appUrl, FIXTURES, realErrors, trackErrors } from "../helpers/app";
import { expectDownload } from "../helpers/downloads";
import { uploadImage } from "../helpers/upload";

// PG-22 — clipboard-out, measured at the surface rather than read off source.
//
// Before the fold, a refused write on `/image-to-ascii` and `/image-to-ansi-art`
// was an uncaught `NotAllowedError`: no banner, no state change, a button that
// looked ignored. `/bluearchive-logo` did show something — the browser's own
// exception text, because its catch preferred `copyError.message` over the
// sentence it had authored, so the user read the literal word `denied`. And the
// other sites each had their private sentence. These arms hold the three claims
// the owner exists for: a refusal always says one sentence, it never says a raw
// browser string, and a success always confirms itself and stops.

const FAILED = "Clipboard access failed. Please try again.";
const UNAVAILABLE = "Clipboard access is not available in this browser.";

/** Make every clipboard write reject, the way a permission denial does. */
async function refuseClipboard(page: Page): Promise<void> {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      get: () => ({
        write: () =>
          Promise.reject(new DOMException("denied", "NotAllowedError")),
        writeText: () =>
          Promise.reject(new DOMException("denied", "NotAllowedError")),
        read: () =>
          Promise.reject(new DOMException("denied", "NotAllowedError")),
        readText: () =>
          Promise.reject(new DOMException("denied", "NotAllowedError")),
      }),
    });
  });
}

/** Remove the clipboard writer entirely — the insecure-origin / old-engine case. */
async function removeClipboard(page: Page): Promise<void> {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      get: () => undefined,
    });
  });
}

/**
 * The owner logs the refusal (`console.error`) on purpose; what must never
 * happen is the pre-fold shape — an exception escaping the click handler. So
 * the assertion is about unhandled errors, not about a silent console.
 */
function expectNoEscape(errors: string[]): void {
  const errs = realErrors(errors);
  expect(
    errs.filter(
      (e) => e.startsWith("pageerror") || /Uncaught|not handled/i.test(e),
    ),
    `errors that escaped the copy handler: ${errs.join(" | ")}`,
  ).toEqual([]);
}

test.describe("a refused clipboard write says one sentence, everywhere", () => {
  test("image-to-ascii: the banner appears where the click used to vanish", async ({
    page,
  }) => {
    test.setTimeout(180_000);
    const errors = trackErrors(page);
    await refuseClipboard(page);

    await page.goto(appUrl("/image-to-ascii"));
    await uploadImage(page, FIXTURES.smallImage);
    const copy = page.getByRole("button", { name: "Copy Text", exact: true });
    await expect(copy, "a result unlocks the copy").toBeEnabled({
      timeout: 90_000,
    });

    await copy.click();
    await expect(
      page.getByRole("alert"),
      "the refusal is announced",
    ).toHaveText(FAILED, { timeout: 30_000 });
    await expect(
      copy,
      "a refused copy does not confirm itself",
    ).toHaveText("Copy Text");
    expectNoEscape(errors);
  });

  test("image-to-ansi-art: the same sentence, not the tool's own wording", async ({
    page,
  }) => {
    test.setTimeout(180_000);
    const errors = trackErrors(page);
    await refuseClipboard(page);

    await page.goto(appUrl("/image-to-ansi-art"));
    await uploadImage(page, FIXTURES.smallImage);
    const copy = page.getByRole("button", { name: "Copy ANSI", exact: true });
    await expect(copy, "a result unlocks the copy").toBeEnabled({
      timeout: 120_000,
    });

    await copy.click();
    await expect(page.getByRole("alert")).toHaveText(FAILED, {
      timeout: 30_000,
    });
    expectNoEscape(errors);
  });

  test("bluearchive-logo: the user is not handed the browser's exception text", async ({
    page,
  }) => {
    test.setTimeout(180_000);
    const errors = trackErrors(page);
    await refuseClipboard(page);

    await page.goto(appUrl("/bluearchive-logo"));
    // An export needs the composition; a delivered file is the proof that the
    // canvas the copy reads from actually exists.
    await expectDownload(page, () =>
      page.getByRole("button", { name: "Download PNG", exact: true }).click(),
      { extension: "png" },
    );

    await page.getByRole("button", { name: "Copy PNG", exact: true }).click();
    const alert = page.getByRole("alert");
    await expect(alert, "the image refusal is announced").toHaveText(FAILED, {
      timeout: 30_000,
    });
    await expect(
      alert,
      "the raw `denied` verdict must not reach the page"
    ).not.toContainText(/denied|NotAllowed|Exception/i);
    expectNoEscape(errors);
  });

  test("image-to-ascii: no writer at all is its own sentence", async ({
    page,
  }) => {
    test.setTimeout(180_000);
    const errors = trackErrors(page);
    await removeClipboard(page);

    await page.goto(appUrl("/image-to-ascii"));
    await uploadImage(page, FIXTURES.smallImage);
    const copy = page.getByRole("button", { name: "Copy Text", exact: true });
    await expect(copy, "a result unlocks the copy").toBeEnabled({
      timeout: 90_000,
    });

    await copy.click();
    await expect(page.getByRole("alert")).toHaveText(UNAVAILABLE, {
      timeout: 30_000,
    });
    expectNoEscape(errors);
  });
});

test.describe("a successful copy puts the artifact on the clipboard", () => {
  test("image-to-ascii: the clipboard holds the rendered text", async ({
    page,
  }) => {
    test.setTimeout(180_000);
    const errors = trackErrors(page);
    await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);

    await page.goto(appUrl("/image-to-ascii"));
    await uploadImage(page, FIXTURES.smallImage);
    const copy = page.getByRole("button", { name: "Copy Text", exact: true });
    await expect(copy, "a result unlocks the copy").toBeEnabled({
      timeout: 90_000,
    });

    const onScreen = (await page.locator("pre").first().innerText()).replace(
      /\r\n/g,
      "\n",
    );
    expect(onScreen.trim().length, "the preview rendered text").toBeGreaterThan(
      0,
    );

    await copy.click();
    // The confirmation is a name change, so it is asserted with a locator for
    // the confirmed name — a `name: "Copy Text"` locator stops matching exactly
    // when the claim becomes true (the metadata spec's shape).
    await expect(
      page.getByRole("button", { name: "Copied", exact: true }),
      "the button confirms itself",
    ).toBeVisible({ timeout: 15_000 });
    const rawClip = await page.evaluate(() => navigator.clipboard.readText());
    const clip = rawClip.replace(/\r\n/g, "\n").trim();
    expect(clip, "clipboard content matches what the user was shown").toBe(
      onScreen.trim(),
    );
    await expect(
      page.getByRole("alert"),
      "a healthy copy says nothing",
    ).toHaveCount(0);
    await expect(
      copy,
      "the confirmation is a state, not a permanent label",
    ).toBeVisible({ timeout: 10_000 });
    expectNoEscape(errors);
  });

  test("bluearchive-logo: an image lands, and the confirmation stops", async ({
    page,
  }) => {
    test.setTimeout(180_000);
    const errors = trackErrors(page);
    await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);

    await page.goto(appUrl("/bluearchive-logo"));
    await expectDownload(page, () =>
      page.getByRole("button", { name: "Download PNG", exact: true }).click(),
      { extension: "png" },
    );

    const copy = page.getByRole("button", { name: "Copy PNG", exact: true });
    await copy.click();
    await expect(
      page.getByRole("button", { name: "Copied PNG", exact: true }),
      "the button confirms itself",
    ).toBeVisible({ timeout: 15_000 });

    const types = await page.evaluate(async () => {
      const items = await navigator.clipboard.read();
      return items.flatMap((item) => item.types);
    });
    expect(types, "an image/png item is on the clipboard").toContain(
      "image/png",
    );

    await expect(
      copy,
      "the confirmation is a state, not a permanent label"
    ).toHaveText("Copy PNG", { timeout: 8_000 });
    await expect(page.getByRole("alert")).toHaveCount(0);
    expectNoEscape(errors);
  });
});
