import { expect, type Page } from "@playwright/test";
import type { BufferFile } from "../fixtures/imageFormatFixtures";

/**
 * The direct-input fallback is only honest on a page with one picker. On a page
 * with several, `.first()` uploads to whichever input happens to lead the DOM —
 * and a rejection produced *there* satisfies assertions written about the picker
 * the test meant to drive. `reports/86` found this in this repository's own
 * census: raising only `background-remover`'s replacement `maxSizeMB` left both
 * replacement assertions green, because the neighbouring main input had produced
 * the message all along. A named trigger is a routing claim, so a page that
 * cannot answer it has to fail loudly instead of guessing.
 *
 * Scoped to an explicit `triggerName`: the generic trigger pattern is the legacy
 * single-input path, and those specs would all turn red on a harness race.
 */
async function refuseToGuess(page: Page, namedTrigger: string): Promise<void> {
  const inputs = await page.locator('input[type="file"]').count();
  if (inputs > 1) {
    throw new Error(
      `trigger "${namedTrigger}" opened no file chooser and this page has ` +
        `${inputs} file inputs — name the picker with inputIndex/inputName/inputSelector`
    );
  }
}

/**
 * Upload a file through the tool's own UI path.
 *
 * Preferred: click a visible user-facing trigger ("Upload", "Choose",
 * "Browse", "Drop", "Replace", …) and answer the resulting file chooser —
 * this exercises the same code path a user does and never guesses the input
 * by DOM index (the Phase 23 lesson: background-remover gains a second
 * file input after the background-mode selection).
 *
 * Fallback: setInputFiles on the first `input[type=file]` (hidden inputs
 * accept this) for surfaces whose trigger is a dropzone without button role.
 */
export async function uploadImage(
  page: Page,
  filePath: string,
  options: { triggerName?: string } = {},
): Promise<void> {
  const triggerPattern = options.triggerName
    ? new RegExp(options.triggerName, "i")
    : /^(upload|choose|browse|select|drop|replace|open|add)/i;

  const buttons = page.getByRole("button", { name: triggerPattern });
  const trigger = buttons.first();
  if ((await buttons.count()) > 0 && (await trigger.isVisible())) {
    try {
      const [chooser] = await Promise.all([
        page.waitForEvent("filechooser", { timeout: 5_000 }),
        trigger.click(),
      ]);
      await chooser.setFiles(filePath);
      return;
    } catch {
      // Chrome can silently reject input.showPicker() (its promise is not
      // covered by the app's sync try/catch), leaving no chooser open.
      // Fall through to the direct-input path instead of hanging.
      if (options.triggerName) await refuseToGuess(page, options.triggerName);
    }
  }

  const input = page.locator('input[type="file"]').first();
  await expect(input).toBeAttached();
  await input.setInputFiles(filePath);
}

/** The shape `setInputFiles` accepts for a byte file: a real `Buffer`. */
type Payload = { name: string; mimeType: string; buffer: Buffer };

/**
 * Playwright's injected `setInputFiles` base64-decodes the `buffer` field, and
 * its serializer only takes that path for a real `Buffer` — a plain `Uint8Array`
 * arrives as an object and `atob` throws `InvalidCharacterError`. The fixture
 * builders are format-pure and return `Uint8Array`, so the conversion happens
 * here, once, rather than in every caller.
 */
function toPayload(file: BufferFile | string): Payload | string {
  if (typeof file === "string") return file;
  return { ...file, buffer: Buffer.from(file.buffer) };
}

/**
 * The buffer form of `uploadImage`, for fixtures the repository must not commit:
 * generated per-format probes and size-boundary files. Same trigger-first path,
 * because "the user can pick it" is the claim under test.
 *
 * Pages with more than one file input (background-remover, watermark-tool) need
 * `inputName` or `inputIndex` — picking `.first()` there would silently upload to
 * the wrong picker and prove nothing about the clone under measurement.
 */
export async function uploadFile(
  page: Page,
  file: BufferFile | string,
  options: PickerTarget & { triggerName?: string } = {},
): Promise<void> {
  const triggerPattern = options.triggerName
    ? new RegExp(options.triggerName, "i")
    : /^(upload|choose|browse|select|drop|replace|open|add)/i;

  const buttons = page.getByRole("button", { name: triggerPattern });
  const trigger = buttons.first();
  // An explicit input handle means "this exact picker", so the generic trigger
  // path is skipped — on a page with two inputs, `.first()` would be a guess.
  // (`!options.inputIndex` would be true for index 0, which is why these are
  // undefined checks rather than truthiness tests.)
  if (
    options.inputName === undefined &&
    options.inputIndex === undefined &&
    options.inputSelector === undefined
  ) {
    if ((await buttons.count()) > 0 && (await trigger.isVisible())) {
      try {
        const [chooser] = await Promise.all([
          page.waitForEvent("filechooser", { timeout: 5_000 }),
          trigger.click(),
        ]);
        await chooser.setFiles(toPayload(file));
        return;
      } catch {
        // Same silent-showPicker fallback as `uploadImage`.
        if (options.triggerName) await refuseToGuess(page, options.triggerName);
      }
    }
  }

  const input = pickInput(page, options);
  await expect(input, `${inputSelector(options)} must exist`).toBeAttached();
  await input.setInputFiles(toPayload(file));
}

/** How a spec names the exact picker when a page has more than one. */
export type PickerTarget = {
  inputName?: string;
  inputIndex?: number;
  /** Escape hatch when the picker is identified by neither a name nor an index. */
  inputSelector?: string;
};

function inputSelector(options: PickerTarget): string {
  return (
    options.inputSelector ??
    (options.inputName
      ? `input[type="file"][name="${options.inputName}"]`
      : 'input[type="file"]')
  );
}

function pickInput(page: Page, options: PickerTarget) {
  return page
    .locator(inputSelector(options))
    .nth(options.inputIndex ?? 0);
}
