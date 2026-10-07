import { expect, test } from "@playwright/test";
import fs from "node:fs";
import { appUrl, FIXTURES, realErrors, trackErrors } from "../helpers/app";
import { expectRepaintGate } from "../helpers/artifact";
import { uploadImage } from "../helpers/upload";
import { expectDownload } from "../helpers/downloads";

// C5 — the primary export of /image-to-ascii is the text artifact itself, and
// no gate asserted it until now: the B13 row clicks the PNG format button, and
// the unit layer (`ascii-helpers.test.ts`) only covers the pure helpers. The
// downloaded TXT must be exactly the string the terminal viewport shows —
// both derive from the same value: `result.text = rows.join("\n")`
// (asciiRenderer.ts:282) is what `downloadAsciiText` writes, and
// AsciiTerminalViewport renders `rows` joined with "\n" (no trailing newline).

test.describe("image-to-ascii text export", () => {
  test("Download TXT emits the exact on-screen text", async ({ page }) => {
    test.setTimeout(180_000);
    const errors = trackErrors(page);
    await page.goto(appUrl("/image-to-ascii"));

    await uploadImage(page, FIXTURES.smallImage);

    const button = page.getByRole("button", {
      name: "Download TXT",
      exact: true,
    });
    await expect(button, "export unlocks").toBeEnabled({ timeout: 90_000 });

    const download = await expectDownload(page, () => button.click(), {
      extension: "txt",
    });
    expect(download.suggestedFilename()).toMatch(/^ascii_\d+\.txt$/);

    const body = fs.readFileSync((await download.path())!, "utf8");

    const pre = page.locator("pre");
    await expect(pre, "one terminal viewport").toHaveCount(1);
    const onScreen = await pre.textContent();

    expect(body.length, "a real rendering, not a stub").toBeGreaterThan(100);
    expect(body).toBe(onScreen);

    expect(realErrors(errors)).toEqual([]);
  });

  /**
   * PG-39 measured this route at **91–92 ms of open-but-stale**: `hasResult` reads
   * the produced text, so through the whole 180 ms debounce it still held the
   * previous render and every button in the card was clickable the entire time.
   * The two halves below are one claim: the gate closes for the window it used to
   * be open in, and the TXT the reopened button then offers is the grid the
   * viewport shows *now* — which only means something because the grid changed.
   */
  test("the gate closes for the debounce, and the next TXT is the new grid", async ({
    page,
  }) => {
    test.setTimeout(180_000);
    const errors = trackErrors(page);
    await page.goto(appUrl("/image-to-ascii"));

    await uploadImage(page, FIXTURES.smallImage);

    const button = page.getByRole("button", {
      name: "Download TXT",
      exact: true,
    });
    await expect(button, "export unlocks").toBeEnabled({ timeout: 90_000 });

    const pre = page.locator("pre");
    await expect(pre, "one terminal viewport").toHaveCount(1);
    const before = await pre.textContent();

    await expectRepaintGate(
      button,
      // The checkbox input is `sr-only` inside a `<label>` that takes the click
      // (CreatorCheckbox.tsx:21, and `reset-defaults.spec.ts:83` documents the same
      // row shape), so the toggle is driven where a user drives it.
      () => page.getByText("Invert output", { exact: true }).click(),
      "/image-to-ascii invert",
    );

    const onScreen = await pre.textContent();
    expect(onScreen, "the toggle really reran the pass").not.toBe(before);

    const download = await expectDownload(page, () => button.click(), {
      extension: "txt",
    });
    expect(fs.readFileSync((await download.path())!, "utf8")).toBe(onScreen);

    expect(realErrors(errors)).toEqual([]);
  });
});
