// Unit layer for the barcode generator's encoders. The CODE128 module
// strings and the EAN-13 module string pinned here were cross-checked
// against an independent implementation (python-barcode) during
// development: every CODE128 pattern-table entry a probe could reach
// (106 of 107 values; 103 is Start A, which this encoder never emits)
// and 130 EAN-13 payloads agreed exactly.
import { describe, expect, it } from "vitest";

import {
  DEFAULT_BARCODE_SETTINGS,
  barcodeFilename,
  barcodeSize,
  barcodeSvg,
  code128Checksum,
  code128ModulesForValue,
  ean13CheckDigit,
  encodeBarcode,
  encodeCode128,
  encodeCode128Symbols,
  encodeEan13,
} from "../../src/features/barcode-generator/lib/barcode.js";

describe("code128Checksum", () => {
  it("is the weighted sum modulo 103", () => {
    // "ABC" in set B: 104 + 33*1 + 34*2 + 35*3 = 310, and 310 mod 103 = 1.
    expect(code128Checksum([104, 33, 34, 35])).toBe(1);
    expect(code128Checksum([105, 12, 34, 56])).toBe(44);
  });
});

describe("encodeCode128Symbols", () => {
  it("encodes plain text in set B with the checksum appended", () => {
    expect(encodeCode128Symbols("ABC")).toEqual([104, 33, 34, 35, 1]);
  });

  it("encodes an even digit string in pure set C", () => {
    expect(encodeCode128Symbols("123456")).toEqual([105, 12, 34, 56, 44]);
  });

  it("spends the last digit of an odd digit string in set B", () => {
    expect(encodeCode128Symbols("12345")).toEqual([105, 12, 34, 100, 21, 54]);
  });

  it("latches into set C for a digit run of four inside text", () => {
    expect(encodeCode128Symbols("AB1234CD")).toEqual([
      104, 33, 34, 99, 12, 34, 100, 35, 36, 102,
    ]);
  });

  it("rejects empty and non-ASCII input honestly", () => {
    expect(() => encodeCode128Symbols("")).toThrow("Enter some text");
    expect(() => encodeCode128Symbols("héllo")).toThrow("printable ASCII");
    expect(() => encodeCode128Symbols("a\tb")).toThrow("printable ASCII");
  });
});

describe("encodeCode128 modules", () => {
  it("matches the independent reference for ABC", () => {
    expect(code128ModulesForValue(104)).toBe("11010010000");
    expect(code128ModulesForValue(106)).toBe("1100011101011");
    expect(encodeCode128("ABC").modules).toBe(
      "11010010000101000110001000101100010001000110110011011001100011101011",
    );
    expect(encodeCode128("ABC").modules).toHaveLength(68);
  });

  it("matches the independent reference for 123456", () => {
    expect(encodeCode128("123456").modules).toBe(
      "11010011100101100111001000101100011100010110100011011101100011101011",
    );
  });

  it("carries the standard quiet zones", () => {
    expect(encodeCode128("ABC").quietZone).toEqual([10, 10]);
  });
});

describe("ean13CheckDigit / encodeEan13", () => {
  it("computes the canonical check digit", () => {
    // The textbook example: 590123412345 takes check digit 7.
    expect(ean13CheckDigit("590123412345")).toBe(7);
  });

  it("appends the computed digit to twelve and validates thirteen", () => {
    expect(encodeEan13("590123412345").text).toBe("5901234123457");
    expect(encodeEan13("5901234123457").text).toBe("5901234123457");
    expect(() => encodeEan13("5901234123458")).toThrow("Check digit mismatch");
    expect(() => encodeEan13("123")).toThrow("12 digits");
    expect(() => encodeEan13("59012341234a")).toThrow("12 digits");
  });

  it("matches the independent reference module for module", () => {
    const encoded = encodeEan13("590123412345");
    expect(encoded.modules).toBe(
      "10100010110100111011001100100110111101001110101010110011011011001000010101110010011101000100101",
    );
    expect(encoded.modules).toHaveLength(95);
    expect(encoded.quietZone).toEqual([11, 7]);
  });
});

describe("size, svg and filename", () => {
  it("sizes the canvas from modules plus quiet zones plus the text band", () => {
    const encoded = encodeCode128("ABC");
    expect(barcodeSize(encoded, DEFAULT_BARCODE_SETTINGS)).toEqual({
      width: (68 + 20) * 3,
      height: 100 + 28,
    });
    expect(
      barcodeSize(encoded, { ...DEFAULT_BARCODE_SETTINGS, showText: false }),
    ).toEqual({ width: (68 + 20) * 3, height: 100 });
  });

  it("emits an SVG with the same geometry and the encoded text", () => {
    const encoded = encodeBarcode("ABC", "code128");
    const svg = barcodeSvg(encoded, DEFAULT_BARCODE_SETTINGS);
    expect(svg).toContain('width="264"');
    expect(svg).toContain('height="128"');
    expect(svg).toContain(">ABC</text>");
    expect(svg).toContain("<rect");
  });

  it("slugs the filename from the encoded text", () => {
    expect(barcodeFilename(encodeCode128("Hello World"), "code128")).toBe(
      "barcode-code128-hello-world",
    );
    expect(barcodeFilename(encodeEan13("590123412345"), "ean13")).toBe(
      "barcode-ean13-5901234123457",
    );
  });
});
