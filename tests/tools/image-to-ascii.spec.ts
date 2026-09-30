import { expect, test } from "@playwright/test";
import fs from "node:fs";
import { appUrl, FIXTURES, realErrors, trackErrors } from "../helpers/app";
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
});
