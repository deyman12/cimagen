import { expect, test } from "@playwright/test";
import fs from "node:fs";
import { appUrl, FIXTURES, realErrors, trackErrors } from "../helpers/app";
import { expectRepaintGate } from "../helpers/artifact";
import { uploadImage } from "../helpers/upload";
import { expectDownload } from "../helpers/downloads";

// C5 — /image-to-emoji-mosaic's primary artifact is the emoji text, and no
// gate asserted it until now: the B13 row clicks the PNG format button. The
// viewport draws a canvas (no DOM text oracle), so the JSON tile map — which
// serialises the same `mosaic.text` the TXT control writes
// (`createEmojiMosaicJson`, emojiMosaicRenderer.ts:199) — is the byte-exact
// oracle: the two downloads must agree on the text they claim to represent.

test.describe("image-to-emoji-mosaic text export", () => {
  test("Download TXT matches the text the JSON tile map serialises", async ({
    page,
  }) => {
    test.setTimeout(180_000);
    const errors = trackErrors(page);
    await page.goto(appUrl("/image-to-emoji-mosaic"));

    await uploadImage(page, FIXTURES.smallImage);

    const txtButton = page.getByRole("button", {
      name: "Download TXT",
      exact: true,
    });
    await expect(txtButton, "export unlocks").toBeEnabled({ timeout: 90_000 });

    const txtDownload = await expectDownload(page, () => txtButton.click(), {
      extension: "txt",
    });
    expect(txtDownload.suggestedFilename()).toMatch(/^emoji_mosaic_\d+\.txt$/);
    const txtBody = fs.readFileSync((await txtDownload.path())!, "utf8");

    const lines = txtBody.split("\n");
    expect(lines.length, "a real mosaic, not a stub").toBeGreaterThan(1);
    for (const line of lines) {
      expect(line.length, "empty cell emojis are spaces, never absence").toBeGreaterThan(0);
    }

    const jsonButton = page.getByRole("button", {
      name: "JSON tile map",
      exact: true,
    });
    await expect(jsonButton).toBeEnabled();
    const jsonDownload = await expectDownload(page, () => jsonButton.click(), {
      extension: "json",
    });
    expect(jsonDownload.suggestedFilename()).toMatch(/^emoji_mosaic_\d+\.json$/);
    const parsed = JSON.parse(
      fs.readFileSync((await jsonDownload.path())!, "utf8"),
    ) as { text: string; rows: number };

    expect(parsed.text).toBe(txtBody);
    expect(parsed.rows).toBe(lines.length);

    expect(realErrors(errors)).toEqual([]);
  });

  /**
   * PG-39 measured this route at **77–82 ms of open-but-stale**: the card gates on
   * `hasMosaic`, which during the 180 ms debounce *is* the previous mosaic, so all
   * four buttons offered the old tile map while the user was looking at a new
   * request. Inverting brightness changes every cell's match, so the artifact the
   * reopened gate hands over is checkable against the artifact before the change —
   * and the JSON map must still agree with the TXT, one render now covering both.
   */
  test("the gate closes for the debounce, and the next export is the new mosaic", async ({
    page,
  }) => {
    test.setTimeout(180_000);
    const errors = trackErrors(page);
    await page.goto(appUrl("/image-to-emoji-mosaic"));

    await uploadImage(page, FIXTURES.smallImage);

    const txtButton = page.getByRole("button", {
      name: "Download TXT",
      exact: true,
    });
    await expect(txtButton, "export unlocks").toBeEnabled({ timeout: 90_000 });
    const first = await expectDownload(page, () => txtButton.click(), {
      extension: "txt",
    });
    const beforeBody = fs.readFileSync((await first.path())!, "utf8");

    await expectRepaintGate(
      txtButton,
      // The input is `sr-only` inside the `<label>` that takes the click
      // (CreatorCheckbox.tsx:21) — drive it where a user does.
      () => page.getByText("Invert brightness", { exact: true }).click(),
      "/image-to-emoji-mosaic invert",
    );

    const second = await expectDownload(page, () => txtButton.click(), {
      extension: "txt",
    });
    const afterBody = fs.readFileSync((await second.path())!, "utf8");
    expect(
      afterBody,
      "the toggle reran the pass and the gate handed over the new frame",
    ).not.toBe(beforeBody);

    const jsonButton = page.getByRole("button", {
      name: "JSON tile map",
      exact: true,
    });
    const jsonDownload = await expectDownload(page, () => jsonButton.click(), {
      extension: "json",
    });
    const parsed = JSON.parse(
      fs.readFileSync((await jsonDownload.path())!, "utf8"),
    ) as { text: string };
    expect(parsed.text, "one render, two artifacts").toBe(afterBody);

    expect(realErrors(errors)).toEqual([]);
  });
});
