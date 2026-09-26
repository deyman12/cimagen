import { expect, type Download, type Page } from "@playwright/test";
import fs from "node:fs";

/** Magic-number checks so a "download" is a real file, not an empty blob. */
const SIGNATURES: Record<string, (head: Buffer) => boolean> = {
  png: (b) => b.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47])),
  jpg: (b) => b[0] === 0xff && b[1] === 0xd8,
  jpeg: (b) => b[0] === 0xff && b[1] === 0xd8,
  webp: (b) =>
    b.subarray(0, 4).toString("ascii") === "RIFF" &&
    b.subarray(8, 12).toString("ascii") === "WEBP",
  zip: (b) => b[0] === 0x50 && b[1] === 0x4b,
  pdf: (b) => b.subarray(0, 4).toString("ascii") === "%PDF",
  ico: (b) => b[0] === 0x00 && b[1] === 0x00 && b[2] === 0x01 && b[3] === 0x00,
};

export type DownloadExpectations = {
  /** e.g. "png" — matched against the suggested filename and file head. */
  extension?: string;
};

/**
 * Click something that must produce a browser download, then assert the
 * download event, filename extension, on-disk existence, non-zero size and
 * (for known types) the file signature. Uses Playwright's download API only
 * — no machine-specific download directories.
 */
export async function expectDownload(
  page: Page,
  click: () => Promise<void>,
  expectations: DownloadExpectations = {},
): Promise<Download> {
  const [download] = await Promise.all([
    page.waitForEvent("download", { timeout: 60_000 }),
    click(),
  ]);

  const name = download.suggestedFilename();
  expect(name.length, "suggested filename").toBeGreaterThan(3);
  if (expectations.extension) {
    expect(name.toLowerCase()).toContain(`.${expectations.extension.toLowerCase()}`);
  }

  const filePath = await download.path();
  expect(filePath, "download persisted to disk").not.toBeNull();
  const stat = fs.statSync(filePath!);
  expect(stat.size, `downloaded file size (${name})`).toBeGreaterThan(0);

  if (expectations.extension && SIGNATURES[expectations.extension]) {
    const fd = fs.openSync(filePath!, "r");
    const head = Buffer.alloc(12);
    fs.readSync(fd, head, 0, 12, 0);
    fs.closeSync(fd);
    expect(
      SIGNATURES[expectations.extension]!(head),
      `${name} should be a real ${expectations.extension} file`,
    ).toBe(true);
  }

  return download;
}
