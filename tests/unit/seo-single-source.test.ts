import { readFileSync, readdirSync } from "node:fs";
import { join, relative, sep } from "node:path";

import { describe, expect, it } from "vitest";

import { appRoutes } from "../../src/app/routes.js";
import { seoConfig } from "../../src/config/seo.js";
import seoPages from "../../src/config/seo-pages.json";

/**
 * B7 (audit CQ-108): the prerender script and the runtime <head> each carried the
 * same 120 page strings. Consolidation is only real if one file owns them, so this
 * spec has two halves: a source census that no other file in `src` or `scripts`
 * contains the prose, and a derivation check that the runtime key space the 29
 * `<SEO pageKey="...">` call sites pass still resolves — a wrong key does not throw,
 * it silently falls back to the home page's metadata.
 */

const ROOT = join(__dirname, "..", "..");
const DATA_FILE = "src/config/seo-pages.json";
const META_FIELDS = ["title", "description", "keywords", "image"] as const;

function sourceFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...sourceFiles(full));
    else if (/\.(ts|tsx|js|json)$/.test(entry.name)) out.push(full);
  }
  return out;
}

function projectSources(): Array<{ rel: string; text: string }> {
  return [...sourceFiles(join(ROOT, "src")), ...sourceFiles(join(ROOT, "scripts"))].map(
    (file) => ({
      rel: relative(ROOT, file).split(sep).join("/"),
      text: readFileSync(file, "utf8"),
    }),
  );
}

// A value written into JSON has its quotes and backslashes escaped, so the raw string
// and its JSON body are both searched — the GTA "Wasted" description needs the second.
function owns(text: string, value: string): boolean {
  return text.includes(value) || text.includes(JSON.stringify(value).slice(1, -1));
}

describe("seo-pages.json (B7 single source)", () => {
  it("carries one entry per route, and no entry without a route", () => {
    const routePaths = appRoutes.map((route) => route.path.replace(/^\//, "")).sort();
    expect(seoPages.pages.map((page) => page.path).sort()).toEqual(routePaths);
  });

  it("has unique paths and unique runtime pageKeys", () => {
    expect(new Set(seoPages.pages.map((p) => p.path)).size).toBe(seoPages.pages.length);
    expect(new Set(seoPages.pages.map((p) => p.pageKey)).size).toBe(seoPages.pages.length);
  });

  it("keeps every meta field a non-empty string", () => {
    for (const page of seoPages.pages) {
      for (const field of META_FIELDS) {
        expect(page[field], `${page.path}.${field}`).toMatch(/\S/);
      }
    }
  });

  it("is the only file in the project that contains the page prose", () => {
    const sources = projectSources();
    for (const page of seoPages.pages) {
      for (const field of META_FIELDS) {
        const owners = sources
          .filter((file) => owns(file.text, page[field]))
          .map((file) => file.rel);
        expect(owners, `${page.path}.${field}`).toEqual([DATA_FILE]);
      }
    }
  });

  it("is read by the prerender script instead of being copied into it", () => {
    const script = readFileSync(join(ROOT, "scripts", "generateSEO.js"), "utf8");
    expect(script).toContain("seo-pages.json");
    expect(script).not.toContain("pages: {");
  });
});

describe("seoConfig derivation (runtime side of B7)", () => {
  it("exposes the JSON values under the pageKey the call sites use", () => {
    for (const page of seoPages.pages) {
      expect(seoConfig.pages[page.pageKey]).toEqual({
        title: page.title,
        description: page.description,
        keywords: page.keywords,
        image: page.image,
      });
    }
    expect(Object.keys(seoConfig.pages)).toHaveLength(seoPages.pages.length);
  });

  it("derives the stub set from the route registry (E2)", () => {
    const script = readFileSync(join(ROOT, "scripts", "generateSEO.js"), "utf8");
    // The generator reads routes.ts as source text (plain Node cannot import the
    // .ts registry on the engine floor), so the shipped matcher is re-run here
    // against the real file and must agree with the live `appRoutes` array.
    const declared = script.match(/const ROUTE_PATH_LITERAL = \/(.+)\/([a-z]*);/);
    expect(declared, "generateSEO.js declares ROUTE_PATH_LITERAL").not.toBeNull();
    if (!declared) throw new Error("ROUTE_PATH_LITERAL is not declared in generateSEO.js");
    const matcher = new RegExp(declared[1] ?? "", declared[2] ?? "");
    const routesSource = readFileSync(join(ROOT, "src", "app", "routes.ts"), "utf8");
    const extracted = [...routesSource.matchAll(matcher)].flatMap((match) =>
      match[1] === undefined ? [] : [match[1]],
    );
    expect(extracted).toEqual(appRoutes.map((route) => route.path));
  });

  it("guards registry-vs-JSON drift in both directions at build time (E2)", () => {
    const script = readFileSync(join(ROOT, "scripts", "generateSEO.js"), "utf8");
    expect(script).toContain("routes.ts");
    expect(script).toContain("readRouteSlugs");
    expect(script).not.toContain("seoConfig.pages");
    expect(script).toContain("registry routes without a page row");
    expect(script).toContain("page rows without a registry route");
  });

  it("shares its site scalars with the JSON", () => {
    expect(seoConfig.siteName).toBe(seoPages.site.siteName);
    expect(seoConfig.siteUrl).toBe(seoPages.site.siteUrl);
    expect(seoConfig.twitterHandle).toBe(seoPages.site.twitterHandle);
    expect(seoConfig.defaultImage).toBe(seoPages.site.defaultImage);
  });

  it("resolves every <SEO pageKey> in the app — an unresolved key falls back to home", () => {
    const callSites = projectSources()
      .filter((file) => file.rel.endsWith(".tsx"))
      .flatMap((file) =>
        [...file.text.matchAll(/pageKey="([^"]+)"/g)].flatMap((m) =>
          m[1] ? [{ rel: file.rel, key: m[1] }] : [],
        ),
      );
    expect(callSites.length).toBeGreaterThan(0);
    for (const site of callSites) {
      expect(seoConfig.pages[site.key], site.rel).toBeDefined();
    }
  });
});
