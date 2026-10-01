import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { appRoutes } from "../../src/app/routes";
import { appUrl } from "../helpers/app";

const here = path.dirname(fileURLToPath(import.meta.url));

// E6/STAT-R6: robots.txt + sitemap.xml are generated from the route registry
// during `npm run build` and ship at FIXED paths under the /cimagen/ base
// (never content-hashed). This spec reads the SERVED artifacts through the
// preview server and derives every expected URL from the live registry — a
// stale sitemap (missing route), a wrong base or a relative loc fails here.
// SITE_URL is a deliberate literal (the deployment origin from
// src/config/seo-pages.json `site.siteUrl`): the served bytes are checked
// against an independent expectation, exactly like appUrl's /cimagen/ base.
const SITE_URL = "https://motebaya.github.io/cimagen";

function routeSlugs(): string[] {
  return appRoutes.map((route) =>
    route.path === "/" ? "" : route.path.replace(/^\//, ""),
  );
}

test.describe("robots.txt + sitemap.xml (E6)", () => {
  test("robots.txt is served at the fixed path and points at the sitemap", async ({
    page,
  }) => {
    const res = await page.request.get(appUrl("/robots.txt"));
    expect(res.status()).toBe(200);
    const body = await res.text();
    expect(body).toContain("User-agent: *");
    expect(body).toContain("Allow: /");
    expect(body).toContain(`Sitemap: ${SITE_URL}/sitemap.xml`);
  });

  test("sitemap.xml lists exactly the registered routes, absolutely", async ({
    page,
  }) => {
    const res = await page.request.get(appUrl("/sitemap.xml"));
    expect(res.status()).toBe(200);
    const body = await res.text();
    expect(body).toContain("<urlset");
    const locs = [...body.matchAll(/<loc>([^<]+)<\/loc>/g)].flatMap((m) =>
      m[1] ? [m[1]] : [],
    );
    const expected = routeSlugs().map((slug) =>
      slug ? `${SITE_URL}/${slug}` : SITE_URL,
    );
    expect(new Set(locs).size).toBe(locs.length);
    expect(new Set(locs)).toEqual(new Set(expected));
    expect(locs).toHaveLength(expected.length);
    for (const loc of locs) expect(loc).toMatch(/^https:\/\//);
  });
});

/**
 * D3 + branding: the brand mark is authored once in the root index.html and the
 * generator inherits it into every document it emits. The unit arms
 * (tests/unit/d3-brand-single-source.test.ts) prove the source no longer holds a
 * second copy; this proves the inheritance actually lands in the SERVED bytes —
 * which is the only place a user ever meets a favicon. A silently truncated
 * scan, a dropped template line or a placeholder that never fills all fail here
 * and nowhere else, because the failure is invisible until the tab is open.
 */
function linkTags(html: string): string[] {
  // Quote-aware: an inline-SVG href is full of `>` and self-closing `/>`, which
  // end a naive `[^>]*>` scan early.
  return [...html.matchAll(/<link(?:[^>"']|"[^"]*"|'[^']*')*>/g)].map((m) =>
    m[0],
  );
}

// The author may wrap the tag over several lines; the generator collapses it to
// one. Normalise both sides before comparing.
const oneLine = (tag: string) => tag.replace(/\s*\n\s*/g, " ");

const iconTags = (html: string) =>
  linkTags(html).filter((tag) => tag.includes('rel="icon"'));

test.describe("served brand mark (D3)", () => {
  test("home and a tool stub serve the one authored favicon, inline", async ({
    page,
  }) => {
    const authored = iconTags(
      readFileSync(path.join(here, "..", "..", "index.html"), "utf8"),
    );
    expect(authored, "the root index.html authors exactly one icon link").
      toHaveLength(1);

    for (const route of ["/", "/face-blur/"]) {
      const res = await page.request.get(appUrl(route));
      expect(res.status()).toBe(200);
      const served = iconTags(await res.text());
      expect(served, `${route} serves exactly one icon link`).toHaveLength(1);
      expect(oneLine(served[0] ?? ""), `${route} serves the authored mark`).toBe(
        oneLine(authored[0] ?? ""),
      );
      // Inline: no build ships a favicon file, so a path here is a dead link.
      expect(served[0]).toContain("data:image/svg+xml,");
    }
  });
});
