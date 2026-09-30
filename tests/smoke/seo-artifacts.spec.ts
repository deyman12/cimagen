import { expect, test } from "@playwright/test";
import { appRoutes } from "../../src/app/routes";
import { appUrl } from "../helpers/app";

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
