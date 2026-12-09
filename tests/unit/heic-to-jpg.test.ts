// Unit layer for the HEIC converter's pure half: file recognition, the
// converted file name, and picking the first image out of a decode that
// may hold several. The decoder itself is covered by the browser suite.
import { describe, expect, it } from "vitest";

import {
  convertedFilename,
  firstDecodedImage,
  isHeicFile,
} from "../../src/features/heic-to-jpg/lib/heicToJpg.js";

describe("isHeicFile", () => {
  it("accepts the HEIC/HEIF mime types and extensions", () => {
    expect(isHeicFile(new File(["x"], "photo.bin", { type: "image/heic" }))).toBe(true);
    expect(isHeicFile(new File(["x"], "photo.bin", { type: "image/heif" }))).toBe(true);
    expect(isHeicFile(new File(["x"], "IMG_4021.HEIC", { type: "" }))).toBe(true);
    expect(isHeicFile(new File(["x"], "img.heif", { type: "" }))).toBe(true);
  });

  it("rejects other files and empty input", () => {
    expect(isHeicFile(new File(["x"], "photo.jpg", { type: "image/jpeg" }))).toBe(false);
    expect(isHeicFile(null)).toBe(false);
    expect(isHeicFile(undefined)).toBe(false);
  });
});

describe("convertedFilename", () => {
  it("keeps the base name and swaps the extension", () => {
    expect(convertedFilename("IMG_4021.HEIC", "jpg")).toBe("IMG_4021.jpg");
    expect(convertedFilename("photo.heif", "png")).toBe("photo.png");
    expect(convertedFilename("", "webp")).toBe("photo.webp");
  });
});

describe("firstDecodedImage", () => {
  it("passes a single blob through with a count of one", () => {
    const blob = new Blob(["a"]);
    expect(firstDecodedImage(blob)).toEqual({ blob, imageCount: 1 });
  });

  it("takes the first of several and reports the count", () => {
    const first = new Blob(["a"]);
    const second = new Blob(["b"]);
    expect(firstDecodedImage([first, second])).toEqual({
      blob: first,
      imageCount: 2,
    });
  });

  it("throws on an empty decode", () => {
    expect(() => firstDecodedImage([])).toThrow("no decodable image");
  });
});
