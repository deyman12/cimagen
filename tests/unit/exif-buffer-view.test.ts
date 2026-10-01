import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { ExifBufferView } from "../../src/features/metadata-viewer/lib/exifBufferView.js";
import { extractMetadata } from "../../src/features/metadata-viewer/lib/metadataExtractor.js";

const FIXTURE = join(__dirname, "..", "fixtures", "gps-image.jpg");

function gpsFile(): File {
  return new File([readFileSync(FIXTURE)], "gps-image.jpg", {
    type: "image/jpeg",
  });
}

describe("metadataExtractor exif-reader method (B18)", () => {
  it("parses the APP1 segment instead of throwing on the Buffer API", async () => {
    const result = await extractMetadata(gpsFile(), "exif-reader");
    expect(result.success, result.error).toBe(true);
    expect(result.fieldCount).toBeGreaterThan(0);
  });

  it("surfaces the GPS IFD the fixture is known to carry", async () => {
    const result = await extractMetadata(gpsFile(), "exif-reader");
    expect(result.hasGPS, result.error).toBe(true);
    expect(result.gps).not.toBeNull();
    const gps = asRecord(asRecord(result.data)?.GPSInfo);
    expect(gps).not.toBeNull();
    expect(Object.keys(gps ?? {}).sort()).toEqual([
      "GPSAltitudeRef",
      "GPSLatitude",
      "GPSLatitudeRef",
      "GPSLongitude",
      "GPSLongitudeRef",
    ]);
  });

  it("still reports the no-APP1 branch as an error, not a parse", async () => {
    const png = new File([readFileSync(join(__dirname, "..", "fixtures", "small-image.png"))], "small-image.png", {
      type: "image/png",
    });
    const result = await extractMetadata(png, "exif-reader");
    expect(result.success).toBe(false);
    expect(result.error).toMatch(/No raw EXIF APP1 segment/);
  });
});

function asRecord(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === "object"
    ? (value as Record<string, unknown>)
    : null;
}

describe("ExifBufferView adapter semantics", () => {
  const bytes = new ExifBufferView([
    0x4d, 0x4d, 0x00, 0x2a, 0x80, 0xff, 0x01, 0x02, 0x03, 0x04,
  ]);

  it("decodes ascii ranges like Buffer.toString", () => {
    expect(bytes.toString("ascii", 0, 3)).toBe("MM\u0000");
    expect(bytes.toString("ascii", 0, 5)).toBe("MM\u0000*\u0000");
    expect(bytes.toString("ascii", 6)).toBe("\u0001\u0002\u0003\u0004");
    expect(bytes.toString("ascii", -4)).toBe("\u0001\u0002\u0003\u0004");
    expect(bytes.toString("ascii", 0, -5)).toBe("MM\u0000*\u0000");
    expect(bytes.toString("ascii", 8, 99)).toBe("\u0003\u0004");
  });

  it("rejects encodings it cannot decode instead of mis-decoding", () => {
    expect(() => bytes.toString("utf16le")).toThrow(RangeError);
  });

  it("reads the integer widths in both endiannesses", () => {
    // Offsets chosen so BE and LE disagree (the 4D 4D pair at 0 is
    // palindromic and vacuous for endianness — first battery caught that).
    expect(bytes.readUInt16BE(2)).toBe(0x002a);
    expect(bytes.readUInt16LE(2)).toBe(0x2a00);
    expect(bytes.readUInt32BE(2)).toBe(0x002a80ff);
    expect(bytes.readUInt32LE(6)).toBe(0x04030201);
    expect(bytes.readInt8(4)).toBe(-128);
    expect(bytes.readInt16BE(4)).toBe(0x80ff - 0x10000);
    expect(bytes.readInt16LE(4)).toBe(0xff80 - 0x10000);
    expect(bytes.readInt32BE(2)).toBe(0x002a80ff);
    expect(bytes.readInt32LE(2)).toBe(0xff802a00 - 0x100000000);
  });

  it("throws RangeError on out-of-bounds reads, like Buffer", () => {
    expect(() => bytes.readUInt16BE(9)).toThrow(RangeError);
    expect(() => bytes.readUInt32BE(7)).toThrow(RangeError);
    expect(() => bytes.readInt8(10)).toThrow(RangeError);
  });

  it("slices to the same class so chained reads keep working", () => {
    // The lib types `slice` as returning the base Uint8Array; the species
    // chain returns this class at runtime, which is what the parser relies on.
    const slice = bytes.slice(2, 6) as ExifBufferView;
    expect(slice).toBeInstanceOf(ExifBufferView);
    expect(slice.toString("ascii")).toBe("\u0000*\u0000\u007f");
    expect(slice.some((x) => x >> 7 > 0)).toBe(true);
    // The slice is a copy over its own buffer: mutation of neither side
    // leaks, and the raw view stays an ArrayBuffer view for sanitizeForJson.
    expect(ArrayBuffer.isView(slice)).toBe(true);
  });
});
