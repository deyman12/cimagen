import { expect, test, type Page } from "@playwright/test";
import { appUrl, realErrors, trackErrors, FIXTURES } from "../helpers/app";
import { uploadImage } from "../helpers/upload";

// Stage 1 item 5 (IN-03), batch S2 — the browser half of the file-input fold.
//
// `tests/unit/file-input-single-source.test.ts` is a *text* ledger. Two of its
// claims are things text can only approximate, and the battery proved it: the
// arm that re-introduces the input reset under a renamed parameter (`M7b`)
// survives the ledger, because `e.target.value = ""` simply is not the string
// `event.target.value = ""`. What those two claims actually are:
//
//   1. **The reset the hook owns.** `useImageFileInput.ts:84` clears
//      `event.target.value` after every selection. That is why choosing the
//      same file twice fires `change` the second time — the native picker
//      suppresses the event when the selection is unchanged. Without it a
//      "Remove, then pick the same file again" flow silently does nothing.
//   2. **The sentences a user reads.** The fold deleted two invented
//      too-large variants and kept three deliberate per-feature messages.
//      Only the rendered string can show which one the user actually gets.
//
// About (1), one honesty note, and it is measured rather than assumed: a
// headless `setInputFiles` is not the OS file dialog — Chromium reports a
// change for it regardless of what the input already held. So the *behavioural*
// cycle ("pick → Remove → pick the same file again") does NOT depend on the
// reset, and building `dist` with `useImageFileInput.ts:84` deleted left that
// test green while the two `inputState` assertions went red (`reports/71`).
// The mechanism check is therefore the load-bearing one: `input.value === ""`
// and `input.files.length === 0` right after a selection, which is exactly the
// state that makes the *native* picker fire on an unchanged selection. The
// behavioural test is kept for what it does prove — the app still reads the
// file after a Remove — not as evidence about the reset.

/** The property the reset leaves behind, read off the live input element. */
async function inputState(page: Page): Promise<{ value: string; files: number }> {
  return page.locator('input[type="file"]').first().evaluate((el) => {
    const input = el as HTMLInputElement;
    return { value: input.value, files: input.files?.length ?? -1 };
  });
}

const OVER_LIMIT = {
  name: "too-big.png",
  mimeType: "image/png",
  buffer: Buffer.alloc(21 * 1024 * 1024, 0),
};

test.describe("file-input fold at the app surface", () => {
  test("advanced-cropper keeps its original wording and clears the input", async ({
    page,
  }) => {
    test.setTimeout(120_000);
    const errors = trackErrors(page);
    await page.goto(appUrl("/advanced-cropper"));

    await uploadImage(page, FIXTURES.invalidText);
    // `git show HEAD` of the deleted clone said exactly this; the fold inherits
    // it from `DEFAULT_INVALID_MESSAGE`, so the visible copy is unchanged.
    await expect(
      page.getByText("Please select a valid image file (PNG, JPG, or WEBP)."),
      "the cropper's own pre-fold sentence, not a generic one",
    ).toBeVisible({ timeout: 15_000 });

    await uploadImage(page, FIXTURES.smallImage);
    await expect(page.getByText("small-image.png")).toBeVisible({
      timeout: 30_000,
    });
    await expect(page.getByText(/valid image file/)).toBeHidden();
    expect(await inputState(page)).toEqual({ value: "", files: 0 });
    expect(realErrors(errors)).toEqual([]);
  });

  test("every folded route leaves the input empty after a pick", async ({
    page,
  }) => {
    test.setTimeout(120_000);
    const errors = trackErrors(page);
    for (const route of [
      "/advanced-cropper",
      "/metadata-viewer",
      "/meme-generator",
    ]) {
      await page.goto(appUrl(route));
      const trigger =
        route === "/meme-generator" ? "Upload Your Image" : undefined;
      await uploadImage(page, FIXTURES.smallImage, { triggerName: trigger });
      expect(
        await inputState(page),
        `${route}: reset is owned by the hook, so the element holds nothing`,
      ).toEqual({ value: "", files: 0 });
    }
    expect(realErrors(errors)).toEqual([]);
  });

  test("metadata-viewer: removing then re-picking the same file still parses", async ({
    page,
  }) => {
    test.setTimeout(120_000);
    const errors = trackErrors(page);
    await page.goto(appUrl("/metadata-viewer"));

    const fieldCount = () =>
      page.evaluate(() => {
        const chip = Array.from(document.querySelectorAll("span")).find((s) =>
          /^\d+ fields$/.test((s.textContent || "").trim()),
        );
        return chip ? Number.parseInt(chip.textContent || "0", 10) : -1;
      });

    await uploadImage(page, FIXTURES.gpsImage);
    await expect.poll(fieldCount, { timeout: 30_000 }).toBeGreaterThan(0);
    const parsed = await fieldCount();

    await page.getByRole("button", { name: "Remove" }).click();
    await expect.poll(fieldCount).toBe(0);

    // The exact file again, one selection later. See the header: this fires
    // under headless `setInputFiles` with or without the reset, so it is a
    // regression check on "the app still reads after Remove", not reset proof.
    await uploadImage(page, FIXTURES.gpsImage);
    // `expect.poll(...).toBe` has no message parameter (`toEqual` does); the
    // `parsed` figure above is the comparison, so a drift is its own report.
    await expect
      .poll(fieldCount, { timeout: 30_000 })
      .toBe(parsed);
    expect(realErrors(errors)).toEqual([]);
  });

  test("meme-generator keeps its per-feature message and gains the canonical too-large one", async ({
    page,
  }) => {
    test.setTimeout(120_000);
    const errors = trackErrors(page);
    await page.goto(appUrl("/meme-generator"));

    const openTemplatePicker = async (
      file: string | { name: string; mimeType: string; buffer: Buffer },
    ) => {
      const chooser = page.waitForEvent("filechooser", { timeout: 10_000 });
      await page.getByRole("button", { name: "Upload Your Image" }).click();
      await (await chooser).setFiles(file);
    };

    await openTemplatePicker(FIXTURES.invalidText);
    await expect(
      page.getByText("Please select a valid image file for the template."),
      "the template picker's own sentence survives the fold as a prop",
    ).toBeVisible({ timeout: 15_000 });

    // The pre-fold clone here said "Template image is too large. Please use an
    // image under 20MB." That wording is gone from the product; the shared
    // sentence is what the user now sees.
    await openTemplatePicker(OVER_LIMIT);
    await expect(
      page.getByText("Image is too large. Please use an image under 20MB."),
    ).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText(/Template image is too large/)).toHaveCount(0);

    await openTemplatePicker(FIXTURES.smallImage);
    await expect(page.getByText(/too large|valid image file/)).toBeHidden({
      timeout: 30_000,
    });
    expect(realErrors(errors)).toEqual([]);
  });
});
