// B20: the address gate decides which host the tool asks for, and `new URL`
// answers that differently depending on the app's own origin. Measured over
// Node 22.14 (ada 2.9.2) and Chromium, agreeing: against an http base
// `https:/host/path` resolves to host `host`, against an https base it resolves
// to a same-origin path. The browser suite runs on http preview and the app
// ships on https, so that arm is invisible at the preview surface and pinned
// here instead — as a string decision, with no engine to disagree with it.
import { describe, expect, it } from "vitest";

import { normalizeHttpAddress } from "../../src/features/html-to-image/lib/htmlFetcher.js";

// Deliberately spelled out rather than imported: this is the text the user
// reads in the banner, so a rewording has to be a deliberate edit here too
// (and the browser gate kills the same mutant at the surface).
const INCOMPLETE_MESSAGE =
  "Enter a complete web address, such as https://example.com/page.";

const BS = "\\";

describe("normalizeHttpAddress", () => {
  it("repairs the one-slash form to the host the user typed", () => {
    // Without the repair this input is a relative reference: on the deployment
    // origin it fetches the app's own `/host/path`, i.e. a 404 painted as the
    // page the user asked for.
    expect(normalizeHttpAddress("https:/host/path")).toBe("https://host/path");
    expect(normalizeHttpAddress("http:/host")).toBe("http://host");
    expect(normalizeHttpAddress("https:/example.com/a/b?c=1")).toBe(
      "https://example.com/a/b?c=1",
    );
    // The typed scheme is normalised, the rest is left for the URL parser.
    expect(normalizeHttpAddress("HTTPS:/Host/Path")).toBe("https://Host/Path");
  });

  it("passes a complete address through unchanged", () => {
    for (const value of [
      "https://example.com/page",
      "http://example.com/",
      "https://host:8080/x",
      "https://user:pw@example.com/x",
      "https://xn--r8jz45g.jp/path",
    ]) {
      expect(normalizeHttpAddress(value)).toBe(value);
    }
  });

  it("refuses an http scheme that never introduces an authority", () => {
    for (const value of [
      "https:host",
      "http:example.com/page",
      "HTTPS:HOST/PATH",
      "https:",
      "http:",
    ]) {
      expect(() => normalizeHttpAddress(value), value).toThrow(
        INCOMPLETE_MESSAGE,
      );
    }
  });

  it("refuses a Windows path instead of looking up its first segment", () => {
    // `\\host\share` used to become a request to host `host`; `https:\host\path`
    // became a request to host `https`. Both are refusals now.
    for (const value of [
      `${BS}host${BS}path`,
      `${BS}${BS}host${BS}share`,
      `https:${BS}host${BS}path`,
      `http:${BS}127.0.0.1${BS}x`,
      `HTTPS:${BS}UPPER${BS}case`,
      `https:${BS}${BS}a${BS}b`,
    ]) {
      expect(() => normalizeHttpAddress(value), value).toThrow(
        INCOMPLETE_MESSAGE,
      );
    }
  });

  it("keeps the frozen prefixer for input with no scheme at all", () => {
    expect(normalizeHttpAddress("example.com/page")).toBe(
      "https://example.com/page",
    );
    // `host:8080/page` is the RFC 3986 §4.2 shape that shares its grammar with
    // `scheme:rest`. Dropping the prefixer would make it a relative reference.
    expect(normalizeHttpAddress("host:8080/page")).toBe(
      "https://host:8080/page",
    );
  });
});
