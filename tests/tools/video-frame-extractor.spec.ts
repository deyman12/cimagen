import { expect, test } from "@playwright/test";
import JSZip from "jszip";
import { appUrl, FIXTURES, realErrors, trackErrors } from "../helpers/app";
import { downloadBytes, fingerprintImage } from "../helpers/artifact";

/**
 * The per-tool contract for `/video-frame-extractor`.
 *
 * The tool's promise is a faithful still: the fixture clip is 320 x 240
 * and three seconds long, so a frame captured at the start must download
 * as a 320 x 240 PNG named with the capture scheme, and the ZIP export
 * must hold one file per captured frame.
 */

test.describe("video-frame-extractor: the tool surface", () => {
  test("frames capture at the video's own size and pack into a ZIP", async ({
    page,
  }) => {
    test.setTimeout(150_000);
    const errors = trackErrors(page);
    await page.goto(appUrl("/video-frame-extractor"), {
      waitUntil: "domcontentloaded",
    });
    await expect(
      page.getByText("Upload a video to capture still frames from it"),
    ).toBeVisible({ timeout: 20_000 });

    await page.locator('input[type="file"]').setInputFiles(FIXTURES.videoClip);
    await expect(page.getByText("320 × 240")).toBeVisible({ timeout: 30_000 });

    const capture = page.getByRole("button", { name: /Capture frame at/ });
    await capture.click();
    const firstDownload = page.getByRole("button", { name: "Download frame 1" });
    await expect(firstDownload).toBeVisible({ timeout: 30_000 });

    await page.getByRole("button", { name: "100%", exact: true }).click();
    await capture.click();
    await expect(
      page.getByRole("button", { name: "Download frame 2" }),
    ).toBeVisible({ timeout: 30_000 });

    const single = await downloadBytes(page, () => firstDownload.click(), {
      extension: "png",
    });
    expect(single.suggestedFilename).toBe("clip_frame-01_at-0.0s.png");
    const print = await fingerprintImage(page, single.bytes);
    expect([print.width, print.height]).toEqual([320, 240]);

    const zipButton = page.getByRole("button", {
      name: "Download all frames (ZIP)",
    });
    const zipped = await downloadBytes(page, () => zipButton.click(), {
      extension: "zip",
    });
    const zip = await JSZip.loadAsync(zipped.bytes);
    const names = Object.keys(zip.files).sort();
    expect(names).toHaveLength(2);
    expect(names[0]).toBe("clip_frame-01_at-0.0s.png");
    expect(names[1]).toMatch(/^clip_frame-02_at-\d+\.\ds\.png$/);

    expect(realErrors(errors), "no console or network failures").toEqual([]);
  });
});
