import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import { appRoutes, nonCatalogueRoutes } from "../../src/app/routes.js";
import { tools } from "../../src/content/tools.js";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const SCRIPT = join(ROOT, "scripts", "generateSEO.js");

/**
 * IN-06 (PG-08 sibling): the drift gate for the third registry.
 *
 * `src/app/routes.ts` says its paths "must stay in sync with the `href` values in
 * src/content/tools.ts". Before this phase that requirement was enforced for two
 * of the three registries — `generateSEO.js` exits 1 when `routes.ts` and
 * `seo-pages.json` disagree — and for none of the catalogue. `tests/smoke/routes.spec.ts`
 * counts the home page's links (`>= appRoutes.length - 1`); it does not name them,
 * so a card whose `href` is misspelled keeps the count at 29 and points at a 404.
 *
 * The pre-state this phase measured (`reports/89`, driven against the built app):
 * 29 catalogue hrefs, 29 tool routes plus `/`, join clean in both directions, and
 * **zero headroom** on the smoke count. So nothing here repairs a live break; the
 * gate exists to refuse the next one at `npm run build`, before a browser test runs.
 *
 * What this layer can prove and what it cannot. It can prove the two lists name
 * the same slugs, that the shipped matcher sees all of them, and that the script
 * really carries both refusals. It cannot prove the homepage RENDERS a card per
 * entry or that clicking it lands — those are DOM claims that belong to
 * `tests/smoke/`, and the count arm there is why the direction "a route lost its
 * card" is already partly caught.
 */

const scriptText = () => readFileSync(SCRIPT, "utf8");

/** Re-run a literal the SCRIPT declares, so the ledger tests the shipped matcher. */
const shippedMatcher = (name: string): RegExp => {
  const declared = scriptText().match(
    new RegExp(`const ${name} = /(.+)/([a-z]*);`),
  );
  expect(declared, `generateSEO.js declares ${name}`).not.toBeNull();
  return new RegExp(declared![1] ?? "", declared![2] ?? "");
};

const catalogueSlugOf = (href: string): string => href.replace(/^\//, "");

describe("registry drift: the catalogue href <-> routes.ts path join (IN-06)", () => {
  it("sees every card: the script's href matcher matches the live catalogue", () => {
    // The failure this arm exists for is not drift between the lists, it is a
    // matcher that quietly misses an entry — a card written with a template
    // literal or a leading constant never matches, the "route without a card"
    // direction empties, and a gate that checks nothing reports green.
    const extracted = [
      ...readFileSync(join(ROOT, "src", "content", "tools.ts"), "utf8").matchAll(
        shippedMatcher("CATALOGUE_HREF_LITERAL"),
      ),
    ].map((match) => catalogueSlugOf(match[1] ?? ""));

    expect(extracted.length, "href entries found in tools.ts").toBe(
      tools.length,
    );
    expect(extracted.sort()).toEqual(tools.map((t) => catalogueSlugOf(t.href)).sort());
  });

  it("sees every route: the script's path matcher matches the live registry", () => {
    const extracted = [
      ...readFileSync(join(ROOT, "src", "app", "routes.ts"), "utf8").matchAll(
        shippedMatcher("ROUTE_PATH_LITERAL"),
      ),
    ].map((match) => match[1]);

    expect(extracted).toEqual(appRoutes.map((route) => route.path));
  });

  it("resolves every catalogue href to a registered route", () => {
    const paths = new Set(appRoutes.map((route) => route.path));
    const dangling = tools
      .map((tool) => tool.href)
      .filter((href) => !paths.has(href));
    expect(dangling, "cards whose href matches no route").toEqual([]);
  });

  it("gives every tool route a card, home and the named surfaces excepted", () => {
    const hrefs = new Set(tools.map((tool) => tool.href));
    const exempt = new Set(["/", ...nonCatalogueRoutes]);
    const unlinked = appRoutes
      .map((route) => route.path)
      .filter((path) => !exempt.has(path))
      .filter((path) => !hrefs.has(path));
    expect(unlinked, "routes with no catalogue card").toEqual([]);
  });

  it("keeps the home exception exactly one route, and never a card", () => {
    // The exemption is `/` because the homepage is a page and not a tool. Pinned
    // as a fact rather than trusted as a filter: if a second path ever joins this
    // set, the phase that added it has to say so here instead of widening a
    // `!== "/"` in a build script where nothing would notice.
    expect(appRoutes.map((r) => r.path).filter((p) => p === "/")).toEqual(["/"]);
    expect(tools.map((t) => catalogueSlugOf(t.href))).not.toContain("");
    expect(tools.map((t) => t.href)).not.toContain("/");
  });

  it("names every non-catalogue surface, and holds it to what that word buys", () => {
    // QL-4 answered the challenge above: `/storage-model` is a product surface,
    // not a tool, so it is exempt from the card census. The exemption is not a
    // free pass — it changes *how* the route must be reachable rather than
    // removing the requirement, so each named path is checked three ways and the
    // list itself is pinned to one entry, meaning a second surface has to be
    // argued for instead of appended to a filter.
    expect(nonCatalogueRoutes).toEqual(["/storage-model"]);
    const paths = new Set(appRoutes.map((route) => route.path));
    const footer = readFileSync(
      join(ROOT, "src", "shared", "ui", "Footer.tsx"),
      "utf8",
    );
    for (const surface of nonCatalogueRoutes) {
      expect(paths.has(surface), `${surface} is a registered route`).toBe(true);
      expect(
        tools.some((tool) => tool.href === surface),
        `${surface} must not grow a catalogue card — a card promises a tool`,
      ).toBe(false);
      // Reachability moves to the shipped shell: a footer link, so the route
      // cannot become a page that only a typed URL can find.
      expect(footer, `${surface} is linked from the footer`).toContain(
        `to="${surface}"`,
      );
    }
  });

  it("carries the surface exemption in the build script, read from the registry", () => {
    // The script must derive the omission from `nonCatalogueRoutes` rather than
    // hard-code a path: a filter spelled in `generateSEO.js` would keep working
    // after the page it excused was deleted, and the stub set would quietly stop
    // matching the registry.
    const script = scriptText();
    expect(script).toContain("nonCatalogueRoutes");
    expect(script).toContain("readNonCatalogueSlugs");
    expect(script).toContain("surface rows in nonCatalogueRoutes with no registry route");
  });

  it("refuses a duplicate card — two entries on one route hide an unreachable tool", () => {
    // The join is a set membership test in both directions, so a repeated href
    // passes it while a different tool goes unlinked from the home page.
    const hrefs = tools.map((tool) => tool.href);
    expect(new Set(hrefs).size, "distinct hrefs").toBe(hrefs.length);
    expect(hrefs.length, "catalogue is not empty").toBeGreaterThan(0);
  });

  it("carries both catalogue refusals in the build script, in both directions", () => {
    const script = scriptText();
    expect(script).toContain("catalogue hrefs without a registry route");
    expect(script).toContain("registry routes without a catalogue href");
    expect(script).toContain("readCatalogueSlugs");
    expect(script).toContain("src/content/tools.ts");
  });

  it("joins all three registries with no orphan in either direction", () => {
    // One place, the whole triple: catalogue href -> route -> page row. The SEO
    // half was already gated (E2); this arm is the one that fails if a future
    // phase adds the third registry's rows but not its check.
    const seoPages = JSON.parse(
      readFileSync(join(ROOT, "src", "config", "seo-pages.json"), "utf8"),
    ) as { pages: Array<{ path: string }> };
    const routeSlugs = appRoutes
      .map((route) => route.path.replace(/^\//, ""))
      .sort();
    const catalogueSlugs = tools.map((tool) => catalogueSlugOf(tool.href)).sort();
    const pageSlugs = seoPages.pages.map((page) => page.path).sort();

    const without = (a: string[], b: string[]) =>
      a.filter((slug) => !new Set(b).has(slug));

    // Home is exempt because it is a page, the named surfaces because they are
    // surfaces, so the omission set is derived from both facts rather than
    // remembered as "one".
    const exemptSlugs = ["", ...nonCatalogueRoutes.map(catalogueSlugOf)].sort();
    expect(without(catalogueSlugs, routeSlugs), "href without a route").toEqual([]);
    expect(
      without(routeSlugs, catalogueSlugs),
      "route without an href",
    ).toEqual(exemptSlugs);
    expect(without(pageSlugs, routeSlugs), "page row without a route").toEqual([]);
    expect(without(routeSlugs, pageSlugs), "route without a page row").toEqual([]);
    expect(catalogueSlugs.length).toBe(pageSlugs.length - exemptSlugs.length);
  });
});
