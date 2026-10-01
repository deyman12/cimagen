import fs from "node:fs";
import { expect, test, type Download, type Page } from "@playwright/test";
import { appUrl, realErrors, trackErrors, FIXTURES } from "../helpers/app";
import { uploadImage } from "../helpers/upload";

// C1 functional layer, metadata-viewer slice. The claims here are all read off
// the exported artifacts — the two metadata files and the metadata-stripped
// image — because that is what this tool exists to produce:
//
//   gps-image_metadata.json   JSON.stringify(parser result, null, 2)
//   gps-image_metadata.txt    the tree, one line per node, two spaces per depth
//   clean_<original name>     canvas re-encode of the decoded pixels
//
// Two facts about the artifacts drove the test design and were measured first:
// the TXT file is the *full* tree while the UI renders it collapsed (34 lines
// at depth 0, 206 indented child lines behind them), and the JSON file drops
// every key whose parser value is `undefined` while the tree still shows those
// rows — so the contracts below are asserted one-directionally (every JSON key
// is a visible row, never the reverse). See audits/testing/11.

/** One `{marker, length}` step of a JPEG segment walk; stops at SOS/EOI. */
type JpegSegment = { marker: number; length: number; payload: Buffer };

function jpegSegments(buf: Buffer): JpegSegment[] {
  const out: JpegSegment[] = [];
  if (buf.length < 4 || buf[0] !== 0xff || buf[1] !== 0xd8) {
    return out;
  }

  let p = 2;
  while (p + 4 <= buf.length) {
    if (buf[p] !== 0xff) break;
    const marker = buf[p + 1] ?? 0;
    if (marker === 0xda || marker === 0xd9) break;
    const length = buf.readUInt16BE(p + 2);
    out.push({
      marker,
      length,
      payload: Buffer.from(buf.subarray(p + 4, p + 2 + length)),
    });
    p += 2 + length;
  }
  return out;
}

function jpegSize(buf: Buffer): { width: number; height: number } | null {
  for (const seg of jpegSegments(buf)) {
    const m = seg.marker;
    if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) {
      return {
        height: seg.payload.readUInt16BE(1),
        width: seg.payload.readUInt16BE(3),
      };
    }
  }
  return null;
}

const EXIF_HEADER = Buffer.from("Exif\0\0", "ascii");

function hasExifApp1(buf: Buffer): boolean {
  return jpegSegments(buf).some(
    (seg) => seg.marker === 0xe1 && seg.payload.subarray(0, 6).equals(EXIF_HEADER),
  );
}

function pngChunks(buf: Buffer): Array<{ type: string; length: number }> {
  const out: Array<{ type: string; length: number }> = [];
  if (buf.subarray(0, 8).toString("hex") !== "89504e470d0a1a0a") return out;
  let p = 8;
  while (p + 8 <= buf.length) {
    const length = buf.readUInt32BE(p);
    out.push({ type: buf.subarray(p + 4, p + 8).toString("ascii"), length });
    p += 12 + length;
  }
  return out;
}

function pngSize(buf: Buffer): { width: number; height: number } | null {
  const ihdr = pngChunks(buf).find((chunk) => chunk.type === "IHDR");
  if (!ihdr) return null;
  // signature (8) + length (4) + type (4) puts the IHDR data at byte 16.
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}

function bytesOf(download: Download): Promise<Buffer> {
  return download.path().then((p) => fs.readFileSync(p!));
}

async function exportButtons(page: Page) {
  return page.evaluate(() =>
    Array.from(document.querySelectorAll("button"))
      .filter((b) => /copy|download/i.test(b.textContent || ""))
      .map((b) => ({
        name: (b.textContent || "").trim(),
        disabled: (b as HTMLButtonElement).disabled,
      })),
  );
}

async function treeRows(page: Page) {
  return page.evaluate(() => {
    const out: Array<{ label: string; value: string; depth0: boolean }> = [];
    for (const btn of Array.from(
      document.querySelectorAll('button[aria-label^="Copy "]'),
    )) {
      const grid = btn.parentElement?.parentElement;
      const labelCell = grid?.children[0];
      const valueCell = grid?.children[1];
      if (!labelCell || !valueCell) continue;
      const padEl = labelCell.querySelector<HTMLElement>(
        '[style*="padding-left"]',
      );
      out.push({
        label: (labelCell.textContent || "").trim(),
        value: (valueCell.textContent || "").trim(),
        depth0: !padEl || ["0px", "18px"].includes(padEl.style.paddingLeft),
      });
    }
    return out;
  });
}

async function exportField(page: Page, label: string): Promise<string | null> {
  return page.evaluate((wanted: string) => {
    for (const p of Array.from(document.querySelectorAll("p"))) {
      if ((p.textContent || "").trim() === wanted) {
        return (p.nextElementSibling?.textContent || "").trim() || null;
      }
    }
    return null;
  }, label);
}

async function visibleFieldCount(page: Page): Promise<number> {
  return page.evaluate(() => {
    const match = Array.from(document.querySelectorAll("span")).find((s) =>
      /^\d+ fields$/.test((s.textContent || "").trim()),
    );
    return match ? Number.parseInt(match.textContent || "0", 10) : -1;
  });
}

async function downloadArtifact(
  page: Page,
  buttonName: string,
): Promise<{ download: Download; buf: Buffer }> {
  const waiter = page.waitForEvent("download", { timeout: 60_000 });
  await page.getByRole("button", { name: buttonName }).click();
  const download = await waiter;
  return { download, buf: await bytesOf(download) };
}

/** The six tags this fixture carries with no value (measured, `.scratch/p26-b19-probe.json`). */
const ABSENT_VALUE_LABELS = [
  "ProfileCMMType",
  "PrimaryPlatform",
  "DeviceManufacturer",
  "DeviceModel",
  "ProfileCreator",
  "GPSAltitudeRef",
];

async function selectMethod(page: Page, title: string): Promise<void> {
  await page.getByRole("button").filter({ hasText: title }).first().click();
  await expect(page.getByText(/Extracting metadata with/)).toHaveCount(0, {
    timeout: 30_000,
  });
  await expect
    .poll(() => visibleFieldCount(page), { timeout: 30_000 })
    .not.toBe(-1);
}

test.describe("metadata viewer exports", () => {
  test("every export is locked before an image is parsed", async ({ page }) => {
    const errors = trackErrors(page);
    await page.goto(appUrl("/metadata-viewer"));
    await expect(
      page.getByRole("heading", { name: "Metadata Viewer" }),
    ).toBeVisible();

    const buttons = await exportButtons(page);
    expect(buttons.map((b) => b.name)).toEqual([
      "Copy JSON",
      "Download JSON",
      "Copy Parsed Text",
      "Download TXT",
      "Download Without Metadata",
    ]);
    expect(buttons.every((b) => b.disabled), "all five start disabled").toBe(true);
    expect(await visibleFieldCount(page)).toBe(0);
    await expect(
      page.getByText("Click to upload or drag and drop"),
    ).toBeVisible();
    expect(realErrors(errors)).toEqual([]);
  });

  test("a non-image is rejected before any parsing", async ({ page }) => {
    const errors = trackErrors(page);
    await page.goto(appUrl("/metadata-viewer"));
    await page.locator('input[type="file"]').first().setInputFiles(FIXTURES.invalidText);

    await expect(page.getByText("Please select a valid image file.")).toBeVisible();
    expect(await visibleFieldCount(page)).toBe(0);
    expect(
      (await exportButtons(page)).every((b) => b.disabled),
      "rejection keeps the exports locked",
    ).toBe(true);
    expect(realErrors(errors)).toEqual([]);
  });

  test("the JSON artifact is the parser result, keyed by the visible tree", async ({
    page,
  }) => {
    const errors = trackErrors(page);
    await page.goto(appUrl("/metadata-viewer"));
    await uploadImage(page, FIXTURES.gpsImage);
    await expect
      .poll(() => treeRows(page).then((r) => r.length), { timeout: 30_000 })
      .toBeGreaterThan(0);

    const { download, buf } = await downloadArtifact(page, "Download JSON");
    expect(download.suggestedFilename()).toBe("gps-image_metadata.json");
    const data = JSON.parse(buf.toString("utf8")) as Record<string, unknown>;

    // The exported filename keeps the original extension: `gps-image.jpg` ->
    // `gps-image_metadata.json`.
    expect(buf.subarray(0, 1).toString("utf8")).toBe("{");
    expect(Object.keys(data).length, "artifact has keys to compare").toBeGreaterThan(20);

    const labels = new Set((await treeRows(page)).map((r) => r.label));
    const missing = Object.keys(data).filter((key) => !labels.has(key));
    expect(missing, "every JSON key is a visible row").toEqual([]);

    // The normalized GPS pair the whole page is built around: DMS rationals in
    // the file, decimal degrees in the artifact.
    expect(data.latitude).toBe(40.5);
    expect(data.longitude).toBe(12.008333333333333);
    expect(Object.keys(data).filter((k) => /gps/i.test(k)).sort()).toEqual([
      "GPSLatitude",
      "GPSLatitudeRef",
      "GPSLongitude",
      "GPSLongitudeRef",
    ]);
    expect(await exportField(page, "GPS")).toBe("Detected");
    expect(realErrors(errors)).toEqual([]);
  });

  test("a valueless tag renders as the placeholder, never the word undefined", async ({
    page,
  }) => {
    const errors = trackErrors(page);
    await page.goto(appUrl("/metadata-viewer"));
    await uploadImage(page, FIXTURES.gpsImage);
    await expect
      .poll(() => treeRows(page).then((r) => r.length), { timeout: 30_000 })
      .toBeGreaterThan(0);

    const rows = await treeRows(page);
    expect(
      rows.filter((r) => r.value === "undefined").map((r) => r.label),
      "no row claims the value is the string undefined",
    ).toEqual([]);
    for (const label of ABSENT_VALUE_LABELS) {
      expect(rows.find((r) => r.label === label)?.value, label).toBe("-");
    }

    const { buf: txtBuf } = await downloadArtifact(page, "Download TXT");
    const txt = txtBuf.toString("utf8");
    expect(
      txt.split("\n").filter((l) => /:\s*undefined$/.test(l)),
      "the TXT artifact carries no literal undefined either",
    ).toEqual([]);
    for (const label of ABSENT_VALUE_LABELS) {
      expect(txt, `${label} keeps its row with the placeholder`).toContain(
        `${label}: -`,
      );
    }

    // JSON.stringify drops an undefined-valued key; that is the format, not a
    // bug to route around here. The contract that must keep holding is the
    // one-directional one: rows may exceed keys, keys must never be missing.
    const { buf: jsonBuf } = await downloadArtifact(page, "Download JSON");
    const data = JSON.parse(jsonBuf.toString("utf8")) as Record<string, unknown>;
    for (const label of ABSENT_VALUE_LABELS) {
      expect(data, `${label} is not serialised`).not.toHaveProperty(label);
    }
    expect(
      Object.keys(data).every((key) => rows.some((r) => r.label === key)),
      "every JSON key is still a visible row",
    ).toBe(true);
    expect(rows.length, "the tree keeps the rows the JSON drops").toBeGreaterThan(
      Object.keys(data).length,
    );
    expect(realErrors(errors)).toEqual([]);
  });

  test("the TXT artifact is the whole tree, not the collapsed view", async ({
    page,
  }) => {
    const errors = trackErrors(page);
    await page.goto(appUrl("/metadata-viewer"));
    await uploadImage(page, FIXTURES.gpsImage);
    await expect
      .poll(() => treeRows(page).then((r) => r.length), { timeout: 30_000 })
      .toBeGreaterThan(0);

    const rowsBefore = await treeRows(page);
    const { download, buf } = await downloadArtifact(page, "Download TXT");
    expect(download.suggestedFilename()).toBe("gps-image_metadata.txt");

    const lines = buf.toString("utf8").split("\n");
    const depthOf = (line: string) =>
      (line.length - line.replace(/^ +/, "").length) / 2;
    const depth0 = lines.filter((l) => depthOf(l) === 0);

    expect(depth0.length, "one depth-0 line per visible row").toBe(
      rowsBefore.length,
    );
    expect(
      lines.length,
      "the file carries nested children the UI hides",
    ).toBeGreaterThan(rowsBefore.length);

    // Same label/value algebra the rows use: `label: displayValue`, two-space
    // indent per depth, groups summarised rather than expanded inline.
    expect(depth0).toContain("JFIFVersion: 257");
    expect(lines).toContain("GPSLatitude: 40, 30, 0");
    // The row the tree summarises as an item count is expanded in full here.
    const groupLine = "RedMatrixColumn: 20 items";
    const groupIndex = lines.indexOf(groupLine);
    expect(groupIndex, "the group line is in the file").toBeGreaterThan(-1);
    const children: string[] = [];
    for (
      let i = groupIndex + 1;
      i < lines.length && depthOf(lines[i] ?? "") === 1;
      i += 1
    ) {
      children.push(lines[i] ?? "");
    }
    expect(children.length, "every item of the group is written out").toBe(20);
    expect(children[0], "array children are indexed").toBe("  [0]: 88");

    // Expanding that group in the UI is what makes the hidden lines reachable,
    // and it reveals exactly the children the file already carried.
    await page
      .getByRole("button", { name: "RedMatrixColumn", exact: true })
      .first()
      .click();
    await expect
      .poll(() => treeRows(page).then((r) => r.length), { timeout: 10_000 })
      .toBe(rowsBefore.length + children.length);
    expect(realErrors(errors)).toEqual([]);
  });

  test("the clean export removes the EXIF segment and keeps the pixels", async ({
    page,
  }) => {
    const errors = trackErrors(page);
    const original = fs.readFileSync(FIXTURES.gpsImage);
    // The fixture must really carry the segment the feature promises to strip.
    expect(hasExifApp1(original), "fixture has a raw APP1 EXIF segment").toBe(true);
    const originalSize = jpegSize(original);
    expect(originalSize).toEqual({ width: 958, height: 1280 });

    await page.goto(appUrl("/metadata-viewer"));
    await uploadImage(page, FIXTURES.gpsImage);
    await expect
      .poll(() => treeRows(page).then((r) => r.length), { timeout: 30_000 })
      .toBeGreaterThan(0);

    const { download, buf } = await downloadArtifact(
      page,
      "Download Without Metadata",
    );
    expect(download.suggestedFilename()).toBe("clean_gps-image.jpg");
    expect(buf.subarray(0, 2).toString("hex"), "still a JPEG").toBe("ffd8");
    expect(hasExifApp1(buf), "APP1 EXIF is gone").toBe(false);
    expect(buf.includes(EXIF_HEADER), "no Exif header anywhere").toBe(false);
    expect(jpegSize(buf), "pixels unchanged").toEqual(originalSize);
    expect(realErrors(errors)).toEqual([]);
  });

  test("the clean export keeps the container for a PNG", async ({ page }) => {
    const errors = trackErrors(page);
    await page.goto(appUrl("/metadata-viewer"));
    await uploadImage(page, FIXTURES.smallImage);
    await expect
      .poll(() => visibleFieldCount(page), { timeout: 30_000 })
      .toBeGreaterThan(0);

    const { download, buf } = await downloadArtifact(
      page,
      "Download Without Metadata",
    );
    // `file.type` selects the encoder, so a PNG in is a PNG out — even though
    // the advertised default is image/jpeg. This fixture is IHDR/IDAT/IEND only
    // to begin with, so it proves the container and geometry survive; the JPEG
    // case above is what proves the segment actually disappears.
    expect(download.suggestedFilename()).toBe("clean_small-image.png");
    const chunks = pngChunks(buf).map((c) => c.type);
    expect(chunks[0], "PNG signature then IHDR").toBe("IHDR");
    expect(chunks[chunks.length - 1], "terminated").toBe("IEND");
    expect(pngSize(buf)).toEqual(pngSize(fs.readFileSync(FIXTURES.smallImage)));
    expect(realErrors(errors)).toEqual([]);
  });

  test("copy and download put the same content in front of the user", async ({
    page,
  }) => {
    test.setTimeout(120_000);
    const errors = trackErrors(page);
    await page.context().grantPermissions([
      "clipboard-read",
      "clipboard-write",
    ]);
    await page.goto(appUrl("/metadata-viewer"));
    await uploadImage(page, FIXTURES.gpsImage);
    await expect
      .poll(() => treeRows(page).then((r) => r.length), { timeout: 30_000 })
      .toBeGreaterThan(0);

    const jsonArtifact = (await downloadArtifact(page, "Download JSON")).buf;
    await page.getByRole("button", { name: "Copy JSON" }).click();
    await expect(page.getByRole("button", { name: "Copied JSON" })).toBeVisible();
    const clipJson = await page.evaluate(() => navigator.clipboard.readText());
    // Chromium hands the clipboard CRLF text; the blob is bare \n.
    expect(clipJson.replace(/\r\n/g, "\n")).toBe(jsonArtifact.toString("utf8"));

    const txtArtifact = (await downloadArtifact(page, "Download TXT")).buf;
    await page.getByRole("button", { name: "Copy Parsed Text" }).click();
    await expect(page.getByRole("button", { name: "Copied Text" })).toBeVisible();
    const clipTxt = await page.evaluate(() => navigator.clipboard.readText());
    expect(clipTxt.replace(/\r\n/g, "\n")).toBe(txtArtifact.toString("utf8"));

    // A row copies its own value, not the whole tree.
    const row = (await treeRows(page))[0]!;
    await page
      .getByRole("button", { name: `Copy ${row.label}`, exact: true })
      .click();
    const clipRow = await page.evaluate(() => navigator.clipboard.readText());
    expect(clipRow).toBe(row.value);

    // The confirmation is temporary; the button returns to its command label.
    await expect(page.getByRole("button", { name: "Copy JSON" })).toBeVisible({
      timeout: 10_000,
    });
    expect(realErrors(errors)).toEqual([]);
  });

  test("export gating follows the parsed result for every method", async ({
    page,
  }) => {
    test.setTimeout(180_000);
    const errors = trackErrors(page);
    await page.goto(appUrl("/metadata-viewer"));
    await uploadImage(page, FIXTURES.gpsImage);
    await expect
      .poll(() => treeRows(page).then((r) => r.length), { timeout: 30_000 })
      .toBeGreaterThan(0);

    const seen: number[] = [];
    for (const title of [
      "Balanced parse",
      "Raw EXIF segment",
      "Expanded tag tree",
    ]) {
      await selectMethod(page, title);
      const fields = await visibleFieldCount(page);
      seen.push(fields);
      expect(
        await exportField(page, "Fields"),
        "the export card reports the same count as the result chip",
      ).toBe(String(fields));

      const buttons = await exportButtons(page);
      const metadataButtons = buttons.filter(
        (b) => !b.name.includes("Without Metadata"),
      );
      for (const button of metadataButtons) {
        expect(
          button.disabled,
          `${button.name} tracks hasMetadata (fields=${fields})`,
        ).toBe(fields === 0);
      }
      // Stripping metadata needs pixels, not parsed fields: it stays available
      // even for a method that surfaced nothing.
      expect(
        buttons.find((b) => b.name.includes("Without Metadata"))?.disabled,
        `${title}: clean export stays enabled`,
      ).toBe(false);
    }

    // Parser redundancy is the product feature here: the methods really do
    // return different views of the same file, so no single method's count can
    // be pinned by the others. Every method must still parse the APP1 segment
    // — B18 was the raw-EXIF method reporting zero for a file that carries one,
    // fixed by the ExifBufferView adapter (reports/44).
    expect(new Set(seen).size, "methods disagree about field counts").toBeGreaterThan(1);
    expect(seen[1], "Raw EXIF segment surfaces the APP1 fields").toBeGreaterThan(0);
    expect(realErrors(errors)).toEqual([]);
  });

  test("the raw EXIF segment renders its GPS IFD as tree rows", async ({
    page,
  }) => {
    const errors = trackErrors(page);
    await page.goto(appUrl("/metadata-viewer"));
    await uploadImage(page, FIXTURES.gpsImage);
    await selectMethod(page, "Raw EXIF segment");

    const rows = await treeRows(page);
    expect(rows.length, "the APP1 parse renders rows").toBeGreaterThan(0);
    // Top-level groups only — children appear on expand; the GPS IFD keys are
    // pinned at depth by tests/unit/exif-buffer-view.test.ts.
    expect(
      rows.map((r) => r.label).sort(),
      "the parse exposes exactly the groups the fixture carries",
    ).toEqual(["GPSInfo", "Image", "bigEndian"]);
    expect(
      await exportField(page, "Fields"),
      "the export card agrees with the chip",
    ).toBe(await visibleFieldCount(page).then(String));
    expect(realErrors(errors)).toEqual([]);
  });

  test("the expanded view exports grouped sections, not a flat map", async ({
    page,
  }) => {
    const errors = trackErrors(page);
    await page.goto(appUrl("/metadata-viewer"));
    await uploadImage(page, FIXTURES.gpsImage);
    await selectMethod(page, "Expanded tag tree");

    const rows = await treeRows(page);
    expect(rows.map((r) => r.label)).toEqual([
      "file",
      "jfif",
      "exif",
      "icc",
      "gps",
    ]);

    const { buf } = await downloadArtifact(page, "Download JSON");
    const data = JSON.parse(buf.toString("utf8")) as Record<
      string,
      Record<string, unknown>
    >;
    expect(Object.keys(data), "grouped, unlike the flat balanced parse").toEqual([
      "file",
      "jfif",
      "exif",
      "icc",
      "gps",
    ]);

    // The group's promise is tag detail: each entry is a value/description pair
    // rather than the bare scalar the balanced parse exports.
    for (const entry of Object.values(data.file ?? {})) {
      const tag = entry as Record<string, unknown>;
      expect(typeof tag, "tags are objects").toBe("object");
      expect(tag).toHaveProperty("description");
    }
    expect(data.file?.["Bits Per Sample"]).toEqual({
      value: 8,
      description: "8",
    });

    // Both working parsers agree on the coordinates they normalise.
    expect(data.gps).toEqual({
      Latitude: 40.5,
      Longitude: 12.008333333333333,
    });
    expect(realErrors(errors)).toEqual([]);
  });

  test("the maps action is built from the parsed coordinates", async ({
    page,
  }) => {
    const errors = trackErrors(page);
    await page.addInitScript(() => {
      const w = window as unknown as { __opened: string[] };
      w.__opened = [];
      window.open = ((url?: string | URL) => {
        w.__opened.push(String(url));
        return null;
      }) as typeof window.open;
    });
    await page.goto(appUrl("/metadata-viewer"));
    await uploadImage(page, FIXTURES.gpsImage);
    await expect
      .poll(() => treeRows(page).then((r) => r.length), { timeout: 30_000 })
      .toBeGreaterThan(0);

    await page.getByRole("button", { name: "Open in Google Maps" }).click();
    expect(
      await page.evaluate(
        () => (window as unknown as { __opened: string[] }).__opened,
      ),
    ).toEqual(["https://www.google.com/maps?q=40.5,12.008333333333333"]);
    expect(realErrors(errors)).toEqual([]);
  });

  test("removing the image locks every export again", async ({ page }) => {
    const errors = trackErrors(page);
    await page.goto(appUrl("/metadata-viewer"));
    await uploadImage(page, FIXTURES.gpsImage);
    await expect
      .poll(() => treeRows(page).then((r) => r.length), { timeout: 30_000 })
      .toBeGreaterThan(0);
    expect(
      (await exportButtons(page)).every((b) => !b.disabled),
      "every export is live while a parsed image is loaded",
    ).toBe(true);

    await page.getByRole("button", { name: "Remove" }).click();
    await expect.poll(() => treeRows(page).then((r) => r.length)).toBe(0);
    expect(
      (await exportButtons(page)).every((b) => b.disabled),
      "all five lock again",
    ).toBe(true);
    expect(await visibleFieldCount(page)).toBe(0);
    await expect(
      page.getByText("Click to upload or drag and drop"),
    ).toBeVisible();
    expect(realErrors(errors)).toEqual([]);
  });
});
