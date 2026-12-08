// Unit layer for the QR studio's pure helpers: download naming and the
// URL check that decides whether a scan result gets an "open link"
// action. Rendering and decoding need a browser and are covered by the
// round-trip Playwright spec.
import { describe, expect, it } from "vitest";

import {
  isProbablyUrl,
  qrFilename,
} from "../../src/features/qr-code-studio/lib/qrStudio.js";

describe("qrFilename", () => {
  it("slugs a URL into a readable filename", () => {
    expect(qrFilename("https://Example.com/Some Page")).toBe(
      "qr_https-example-com-some-page",
    );
  });

  it("falls back to a plain name when nothing slug-able remains", () => {
    expect(qrFilename("!!!")).toBe("qr_code");
    expect(qrFilename("")).toBe("qr_code");
  });

  it("caps long content and never ends on a dash", () => {
    const name = qrFilename("a".repeat(80));
    expect(name.length).toBeLessThanOrEqual(3 + 40);
    expect(name.endsWith("-")).toBe(false);
  });
});

describe("isProbablyUrl", () => {
  it("accepts http and https links", () => {
    expect(isProbablyUrl("https://example.com/x")).toBe(true);
    expect(isProbablyUrl("http://example.com")).toBe(true);
  });

  it("rejects plain text and other schemes", () => {
    expect(isProbablyUrl("hello world")).toBe(false);
    expect(isProbablyUrl("ftp://example.com")).toBe(false);
    expect(isProbablyUrl("WIFI:T:WPA;S:home;;")).toBe(false);
  });
});
