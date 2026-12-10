import { readFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

import { describe, expect, it } from "vitest";

import { appRoutes } from "../../src/app/routes.js";

/**
 * E6 (roadmap STAT-R6): robots.txt + sitemap.xml generated from the route
 * registry during `npm run build`. The builders are pure and import-safe
 * (scripts/seoArtifacts.js); this suite pins their exact bytes, the
 * determinism the two-build discipline depends on, the registry derivation,
 * and the generateSEO.js wiring that writes them into dist.
 */

interface SeoArtifactsCore {
  buildRobotsTxt: (siteUrl: string) => string;
  buildSitemapXml: (slugs: string[], siteUrl: string) => string;
}

const ROOT = join(__dirname, "..", "..");
const SCRIPT_PATH = join(ROOT, "scripts", "seoArtifacts.js");
const SITE_URL = "https://motebaya.github.io/cimagen";

// tsc -p tests runs without allowJs, so the script is loaded at runtime by URL
// instead of a type-checked static import.
const core = (await import(
  /* @vite-ignore */ pathToFileURL(SCRIPT_PATH).href
)) as SeoArtifactsCore;

function registrySlugs(): string[] {
  return appRoutes.map((route) =>
    route.path === "/" ? "" : route.path.replace(/^\//, ""),
  );
}

function locsOf(xml: string): string[] {
  return [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].flatMap((m) =>
    m[1] ? [m[1]] : [],
  );
}

describe("seoArtifacts builders (E6)", () => {
  it("emits robots.txt with the allow-all posture and the sitemap pointer", () => {
    expect(core.buildRobotsTxt(SITE_URL)).toBe(
      "User-agent: *\nAllow: /\n\nSitemap: https://motebaya.github.io/cimagen/sitemap.xml\n",
    );
  });

  it("emits a loc-only sitemap: home verbatim, slugs joined to the origin", () => {
    const xml = core.buildSitemapXml(["", "thumbnail-maker"], "https://example.test");
    expect(xml).toBe(`<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url>
    <loc>https://example.test</loc>
  </url>
  <url>
    <loc>https://example.test/thumbnail-maker</loc>
  </url>
</urlset>
`);
  });

  it("is deterministic — same inputs, byte-equal outputs", () => {
    const slugs = registrySlugs();
    expect(core.buildRobotsTxt(SITE_URL)).toBe(core.buildRobotsTxt(SITE_URL));
    expect(core.buildSitemapXml(slugs, SITE_URL)).toBe(
      core.buildSitemapXml(slugs, SITE_URL),
    );
  });

  it("carries no build-date machinery: no lastmod/changefreq/priority in the bytes", () => {
    const bytes =
      core.buildRobotsTxt(SITE_URL) +
      core.buildSitemapXml(registrySlugs(), SITE_URL);
    expect(bytes).not.toContain("lastmod");
    expect(bytes).not.toContain("changefreq");
    expect(bytes).not.toContain("priority");
    const source = readFileSync(SCRIPT_PATH, "utf8");
    expect(source).not.toContain("new Date");
    expect(source).not.toContain("toISOString");
  });
});

describe("seoArtifacts registry derivation (E6)", () => {
  it("turns the 45-route registry into one absolute loc each, home included", () => {
    const slugs = registrySlugs();
    const xml = core.buildSitemapXml(slugs, SITE_URL);
    const locs = locsOf(xml);
    expect(locs).toHaveLength(appRoutes.length);
    expect(locs).toHaveLength(45);
    expect(new Set(locs).size).toBe(locs.length);
    expect(locs).toContain(SITE_URL);
    for (const route of appRoutes) {
      const expected =
        route.path === "/" ? SITE_URL : `${SITE_URL}${route.path}`;
      expect(locs, route.path).toContain(expected);
    }
    for (const loc of locs) expect(loc).toMatch(/^https:\/\//);
    expect([...xml.matchAll(/<url>/g)]).toHaveLength(slugs.length);
  });
});

describe("seoArtifacts build wiring (E6)", () => {
  it("generateSEO.js imports the builders and writes both files into dist", () => {
    const script = readFileSync(join(ROOT, "scripts", "generateSEO.js"), "utf8");
    expect(script).toContain('from "./seoArtifacts.js"');
    expect(script).toContain("buildRobotsTxt(seoConfig.siteUrl)");
    expect(script).toContain("buildSitemapXml(routeSlugs, seoConfig.siteUrl)");
    expect(script).toContain('path.join(distDir, "robots.txt")');
    expect(script).toContain('path.join(distDir, "sitemap.xml")');
  });
});
