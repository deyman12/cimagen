import { expect, test } from "@playwright/test";
import fs from "node:fs";
import { appUrl, FIXTURES, realErrors, trackErrors } from "../helpers/app";
import { expectRepaintGate } from "../helpers/artifact";
import { uploadImage } from "../helpers/upload";
import { expectDownload } from "../helpers/downloads";

// C5 — /image-to-ansi-art's primary artifact is the terminal text. Both text
// controls are one call (`downloadAnsiText(result, extension)`,
// useAnsiExport.ts:50) writing `result.formattedText`; under the shipped
// defaults (`outputFormat: "raw"`, `optimizeEscapeCodes: true`,
// `addResetAtEnd: true`, ansiConstants.ts:63-66) that is `buildAnsiText`'s
// output: per-cell escape runs, every line terminated by an SGR reset, lines
// joined with "\n". The PNG control is already asserted by the B13 row; this
// spec pins the two text artifacts — the extension split and the content.

const ESC = String.fromCharCode(27);
const SGR = new RegExp(`${ESC}\\[[0-9;]*m`, "g");

test.describe("image-to-ansi-art text export", () => {
  test("TXT and ANSI agree byte-for-byte and match the on-screen grid", async ({
    page,
  }) => {
    test.setTimeout(180_000);
    const errors = trackErrors(page);
    await page.goto(appUrl("/image-to-ansi-art"));

    await uploadImage(page, FIXTURES.smallImage);

    const txtButton = page.getByRole("button", {
      name: "Download TXT",
      exact: true,
    });
    await expect(txtButton, "export unlocks").toBeEnabled({ timeout: 90_000 });

    const txtDownload = await expectDownload(page, () => txtButton.click(), {
      extension: "txt",
    });
    expect(txtDownload.suggestedFilename()).toMatch(/^ansi_art_\d+\.txt$/);
    const txtBody = fs.readFileSync((await txtDownload.path())!, "utf8");

    const ansiButton = page.getByRole("button", {
      name: "Download ANSI",
      exact: true,
    });
    await expect(ansiButton).toBeEnabled();
    const ansiDownload = await expectDownload(page, () => ansiButton.click(), {
      extension: "ansi",
    });
    expect(ansiDownload.suggestedFilename()).toMatch(/^ansi_art_\d+\.ansi$/);
    const ansiBody = fs.readFileSync((await ansiDownload.path())!, "utf8");

    // The two controls differ only by the extension they suggest.
    expect(ansiBody).toBe(txtBody);

    const lines = txtBody.split("\n");
    expect(lines.length, "a real grid, not a stub").toBeGreaterThan(5);
    for (const line of lines) {
      expect(
        line.endsWith(`${ESC}[0m`),
        `line ends with the per-row reset: …${JSON.stringify(line.slice(-8))}`,
      ).toBe(true);
    }

    // Stripping the SGR sequences must reproduce the viewport exactly: one
    // <pre> per rendered grid row (AnsiTerminalViewport.tsx:60), cells in
    // order, rows joined with "\n".
    const rows = page.locator("pre.m-0");
    const count = await rows.count();
    expect(count, "one <pre> per grid row").toBe(lines.length);
    expect(txtBody.replace(SGR, "")).toBe((await rows.allTextContents()).join("\n"));

    expect(realErrors(errors)).toEqual([]);
  });

  /**
   * PG-39 measured this route at **92–100 ms of open-but-stale**. `AnsiExportCard`
   * gates on `!ansiResult`, the produced frame, so every one of its five buttons was
   * clickable through the 180 ms debounce while `ansiResult` still held the previous
   * grid. Nudging Columns is the cheapest change that must move the artifact: the
   * grid width is the parameter, so the reopened download has to match the new
   * viewport and not the one it replaced.
   */
  test("the gate closes for the debounce, and the next TXT is the new grid", async ({
    page,
  }) => {
    test.setTimeout(180_000);
    const errors = trackErrors(page);
    await page.goto(appUrl("/image-to-ansi-art"));

    await uploadImage(page, FIXTURES.smallImage);

    const button = page.getByRole("button", {
      name: "Download TXT",
      exact: true,
    });
    await expect(button, "export unlocks").toBeEnabled({ timeout: 90_000 });

    const rows = page.locator("pre.m-0");
    await expect(rows.first(), "the grid paints").toBeVisible({ timeout: 30_000 });
    const before = (await rows.allTextContents()).join("\n");

    await expectRepaintGate(
      button,
      () => page.getByLabel("Columns", { exact: true }).press("ArrowRight"),
      "/image-to-ansi-art columns",
    );

    const onScreen = (await rows.allTextContents()).join("\n");
    expect(onScreen, "the grid really got a new width").not.toBe(before);

    const download = await expectDownload(page, () => button.click(), {
      extension: "txt",
    });
    const body = fs.readFileSync((await download.path())!, "utf8");
    expect(body.replace(SGR, ""), "the reopened button exports the current frame").toBe(
      onScreen,
    );

    expect(realErrors(errors)).toEqual([]);
  });
});
