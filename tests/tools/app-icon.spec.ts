import { expect, test } from "@playwright/test";
import JSZip from "jszip";
import fs from "node:fs";
import { appUrl, realErrors, trackErrors, FIXTURES } from "../helpers/app";
import { uploadImage } from "../helpers/upload";
import { expectDownload } from "../helpers/downloads";

// App icon generation is local canvas work + JSZip packaging. Most of this
// file only proves a real file arrived, but the launcher-label cases unpack it:
// the defect they pin (PD-2) was that the App Name field reached nothing in the
// artifact, and no magic-byte check can see that.

const LABEL_ENTRY = "android/values/strings.xml";
const DEFAULT_BUNDLE_ENTRIES = 52;

async function openZip(download: {
  path: () => Promise<string | null>;
}): Promise<Map<string, Buffer>> {
  const zip = await JSZip.loadAsync(fs.readFileSync((await download.path())!));
  const entries = new Map<string, Buffer>();
  for (const [name, entry] of Object.entries(zip.files)) {
    entries.set(name, entry.dir ? Buffer.alloc(0) : await entry.async("nodebuffer"));
  }
  return entries;
}

function appNameField(page: import("@playwright/test").Page) {
  // This field's `<label>` is not programmatically associated with its input
  // (a standing risk in this settings card), so the sibling axis is the only
  // way to reach the control without guessing a DOM index.
  return page
    .locator("label", { hasText: /^App Name$/ })
    .locator("xpath=following-sibling::input[1]");
}

async function exportZip(page: import("@playwright/test").Page) {
  const downloadZip = page.getByRole("button", { name: "Download ZIP" });
  await expect(downloadZip).toBeEnabled({ timeout: 60_000 });
  return expectDownload(page, () => downloadZip.click(), { extension: "zip" });
}

test.describe("app icon generator", () => {
  test("upload -> ZIP export with icon set", async ({ page }) => {
    test.setTimeout(120_000);
    const errors = trackErrors(page);
    await page.goto(appUrl("/app-icon-generator"));
    await uploadImage(page, FIXTURES.smallImage);

    await exportZip(page);

    expect(realErrors(errors)).toEqual([]);
  });

  test("the App Name reaches the ZIP as the Android launcher label", async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await page.goto(appUrl("/app-icon-generator"));
    await uploadImage(page, FIXTURES.smallImage);
    await appNameField(page).fill("Zephyr Probe");
    // The sibling field that already reached the bundle. Nothing unpacked the
    // icon filenames before this, so "Android File Name works" was a claim no
    // test could contradict — and the label and the filenames are set by two
    // different options, which is exactly how one of them going missing stays
    // invisible.
    await page
      .locator("label", { hasText: /^Android File Name$/ })
      .locator("xpath=following-sibling::input[1]")
      .fill("zephyr_icon");

    const entries = await openZip(await exportZip(page));
    expect(entries.get(LABEL_ENTRY)?.toString("utf8")).toBe(
      [
        '<?xml version="1.0" encoding="utf-8"?>',
        "<resources>",
        '    <string name="app_name">Zephyr Probe</string>',
        "</resources>",
      ].join("\n"),
    );
    // One file more than a blank name writes: the label, and nothing else.
    expect(entries.size).toBe(DEFAULT_BUNDLE_ENTRIES + 1);
    for (const name of [
      "android/mipmap-xxxhdpi/zephyr_icon.png",
      "android/mipmap-xxxhdpi/zephyr_icon_round.png",
      "android/mipmap-hdpi/zephyr_icon_foreground.png",
      "android/zephyr_icon-web.png",
    ]) {
      expect(entries.has(name), name).toBe(true);
    }
    expect(
      entries.has("android/mipmap-xxxhdpi/ic_launcher.png"),
      "the default name must not survive a custom one",
    ).toBe(false);
  });

  test("a name the resource cannot hold raw still round-trips as valid XML", async ({
    page,
  }) => {
    test.setTimeout(120_000);
    const typed = `Bob's <Co> & "X"`;
    await page.goto(appUrl("/app-icon-generator"));
    await uploadImage(page, FIXTURES.smallImage);
    await appNameField(page).fill(typed);

    const entries = await openZip(await exportZip(page));
    const label = entries.get(LABEL_ENTRY)!.toString("utf8");
    expect(label).toContain("Bob\\'s &lt;Co&gt; &amp; \\\"X\\\"");

    // The byte check says what was written; this says a tool can read it. Note
    // what the parse does and does not undo: `&lt;` and `&amp;` are the XML
    // layer, so they come back as `<` and `&`, while `\'` and `\"` are `aapt`
    // escapes and survive as literal text — a browser has no `aapt`. That
    // second layer is therefore covered by the escaping table in
    // `tests/unit/app-icon-android-strings.test.ts`, not here, and the expected
    // value below is written to prove exactly that split.
    const decoded = await page.evaluate((xml) => {
      const doc = new DOMParser().parseFromString(xml, "application/xml");
      if (doc.querySelector("parsererror")) return "PARSE ERROR";
      return doc.querySelector("string[name='app_name']")?.textContent ?? null;
    }, label);
    expect(decoded).toBe(`Bob\\'s <Co> & \\"X\\"`);
  });

  test("no App Name writes no launcher label, and leaves the bundle as it was", async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await page.goto(appUrl("/app-icon-generator"));
    await uploadImage(page, FIXTURES.smallImage);

    const blank = await openZip(await exportZip(page));
    expect(blank.has(LABEL_ENTRY), "a blank name writes no resource").toBe(
      false,
    );
    // The frozen entry count of the bundle this tool shipped before the label
    // existed: an untouched field must not add a file to it.
    expect(blank.size).toBe(DEFAULT_BUNDLE_ENTRIES);

    // A field of spaces is blank. Without the trim this is the one case that
    // ships an empty label over a developer's real app name.
    await appNameField(page).fill("   ");
    const spaces = await openZip(await exportZip(page));
    expect(spaces.has(LABEL_ENTRY), "spaces are not a name").toBe(false);
    expect(spaces.size).toBe(DEFAULT_BUNDLE_ENTRIES);
  });

  test("the summary row reads the name it will export, or a dash", async ({
    page,
  }) => {
    await page.goto(appUrl("/app-icon-generator"));
    const appRow = page
      .locator("div")
      .filter({ has: page.locator("p", { hasText: /^App$/ }) })
      .last();
    await expect(appRow).toContainText("-");

    await uploadImage(page, FIXTURES.smallImage);
    await appNameField(page).fill("Zephyr");
    await expect(appRow.locator("p").last()).toHaveText("Zephyr");

    // The dash is the summary saying "no label will be written", so it has to
    // agree with the export rule above and treat spaces as absence.
    await appNameField(page).fill("   ");
    await expect(appRow.locator("p").last()).toHaveText("-");
  });

  test("the App Name field is empty with a hint, not pre-filled with a placeholder value", async ({
    page,
  }) => {
    await page.goto(appUrl("/app-icon-generator"));
    const field = appNameField(page);
    expect(await field.inputValue()).toBe("");
    await expect(field).toHaveAttribute("placeholder", "My App");
  });
});
