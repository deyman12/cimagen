// Unit layer for the PDF-to-image planning: pixel sizes at each render
// scale, zero-padded page file names, and PDF file recognition. Rendering
// itself is covered by the browser suite.
import { describe, expect, it } from "vitest";

import {
  isPdfFile,
  pageFilename,
  pagePixelSize,
} from "../../src/features/pdf-to-image/lib/pdfToImage.js";

describe("pagePixelSize", () => {
  it("renders one pixel per point at scale 1", () => {
    // A4 is 595.28 x 841.89 points.
    expect(pagePixelSize(595.28, 841.89, 1)).toEqual({ width: 595, height: 842 });
  });

  it("multiplies both dimensions by the scale", () => {
    expect(pagePixelSize(612, 792, 2)).toEqual({ width: 1224, height: 1584 });
    expect(pagePixelSize(612, 792, 1.5)).toEqual({ width: 918, height: 1188 });
  });

  it("never drops a dimension below one pixel", () => {
    expect(pagePixelSize(0.2, 0.4, 1)).toEqual({ width: 1, height: 1 });
  });
});

describe("pageFilename", () => {
  it("pads the page number to two digits for short documents", () => {
    expect(pageFilename("report", 3, 9, "png")).toBe("report_page-03.png");
    expect(pageFilename("report", 9, 9, "jpg")).toBe("report_page-09.jpg");
  });

  it("widens the padding to the page count's own width", () => {
    expect(pageFilename("book", 7, 240, "png")).toBe("book_page-007.png");
    expect(pageFilename("book", 240, 240, "png")).toBe("book_page-240.png");
  });
});

describe("isPdfFile", () => {
  it("accepts the PDF mime type and the .pdf extension", () => {
    expect(isPdfFile(new File(["x"], "scan.bin", { type: "application/pdf" }))).toBe(
      true,
    );
    expect(isPdfFile(new File(["x"], "Scan.PDF", { type: "" }))).toBe(true);
  });

  it("rejects other files and empty input", () => {
    expect(isPdfFile(new File(["x"], "photo.png", { type: "image/png" }))).toBe(false);
    expect(isPdfFile(null)).toBe(false);
    expect(isPdfFile(undefined)).toBe(false);
  });
});
