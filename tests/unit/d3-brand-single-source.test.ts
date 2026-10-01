// D3 + branding (mandate §5): the brand mark is authored once and everything
// else inherits it. Before this, the header rendered one glyph and the favicon a
// different one, and that second glyph was hand-copied into the stub generator —
// three places to keep in step, two of them already out of step.
//
// The browser side of the item (hero CTA, catalogue landmark, heading order) is
// pinned in tests/smoke/home-explore.spec.ts; what only a source read can prove
// is that the build script no longer carries its own copy.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { describe, expect, it } from "vitest";

// tsc -p tests runs without allowJs, so the pure builders are loaded at runtime
// by URL (the same trick as tests/unit/seo-single-source.test.ts).
interface SeoArtifacts {
  extractIconTag: (html: string) => string | null;
}
const { extractIconTag } = (await import(
  pathToFileURL(join(__dirname, "..", "..", "scripts", "seoArtifacts.js")).href
)) as SeoArtifacts;

const ROOT = join(__dirname, "..", "..");
const read = (rel: string) =>
  readFileSync(join(ROOT, rel), "utf8").replace(/\r\n/g, "\n");

describe("brand mark single source", () => {
  const indexHtml = read("index.html");
  const generateSeo = read("scripts/generateSEO.js");

  it("ships exactly one icon link, as an inline SVG", () => {
    // Quote-aware, like extractIconTag: a `[^>]*>` scan stops inside the URI.
    const tags = [
      ...indexHtml.matchAll(/<link(?:[^>"']|"[^"]*"|'[^']*')*>/g),
    ].map((match) => match[0]);
    const icons = tags.filter((tag) => tag.includes('rel="icon"'));
    expect(icons).toHaveLength(1);
    // Inline, because no build ships a favicon file — the E2a arms assert that
    // the runtime head must not link one either.
    expect(icons[0]).toContain("data:image/svg+xml,");
    expect(indexHtml).not.toMatch(/rel="(?:apple-touch-icon|mask-icon)"/);
  });

  it("draws the header glyph, not a generic picture icon", () => {
    // The header mark (src/shared/ui/Header.tsx) is a stroked frame holding a
    // contour and a sun. The favicon is the same three parts: an outlined tile
    // and frame, one stroked contour, one filled dot.
    const icon = extractIconTag(indexHtml)!;
    expect(icon.match(/<rect/g)).toHaveLength(2);
    expect(icon).toContain("fill='none'");
    expect(icon.match(/<path/g)).toHaveLength(1);
    expect(icon).toContain("<circle");
    // The retired glyph was a filled mountain plus a filled disc — solid shapes
    // with an opacity hack, and it matched nothing else in the app.
    expect(icon).not.toContain("opacity=");
  });

  it("generates stubs from the built document instead of a second copy", () => {
    expect(generateSeo).toContain("extractIconTag(viteHTML)");
    expect(generateSeo).toContain("${faviconTag}");
    // The whole point: no data-URI survives inside the generator.
    expect(generateSeo).not.toContain("data:image/svg+xml");
    // A missing icon in the built head is a build regression, said out loud.
    expect(generateSeo).toMatch(/console\.warn\(\s*"generateSEO: no <link/);
  });
});

/**
 * The extraction is where this could have gone quietly wrong: the favicon href
 * is inline SVG markup full of `>` characters, so a `[^>]*>` scan yields a
 * truncated tag the browser then ignores. Pinned against the real document.
 */
describe("extractIconTag", () => {
  it("returns the whole tag of the shipped inline favicon", () => {
    const tag = extractIconTag(read("index.html"));
    expect(tag).not.toBeNull();
    expect(tag!.startsWith('<link rel="icon"')).toBe(true);
    expect(tag!.endsWith("/>")).toBe(true);
    // A truncated tag loses the closing `</svg>` inside the URI.
    expect(tag).toContain("</svg>");
    expect(tag).not.toContain("\n");
  });

  it("returns null when the head has no icon", () => {
    expect(extractIconTag("<html><head><title>x</title></head>")).toBeNull();
  });

  it("spans the `>` characters inside a data URI", () => {
    const html =
      '<link rel="stylesheet" href="a.css" />\n' +
      '<link\n  rel="icon"\n  href="data:image/svg+xml,<svg><rect/></svg>"\n/>\n' +
      '<link rel="icon" href="second.svg" />';
    const tag = extractIconTag(html);
    expect(tag).toContain("data:image/svg+xml,<svg><rect/></svg>");
    expect(tag).not.toContain("second.svg");
  });
});
