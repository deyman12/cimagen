import { expect, test } from "@playwright/test";
import { appRoutes, nonCatalogueRoutes } from "../../src/app/routes";
import { appUrl, realErrors, trackErrors } from "../helpers/app";

// Route-level smoke for EVERY registered route (spec: the route registry is
// the source of truth — no hand-duplicated list). Per route:
//   - deep-link navigation through the /cimagen/ base + prerendered stub
//   - lazy feature chunk loads and the shell renders visible content in <main>
//   - document title is set (stub + SEO contract)
//   - zero uncaught page errors / app console errors
// Expensive processing is deliberately NOT repeated here; critical flows
// live in tests/tools/.

test.describe("route smoke", () => {
  for (const route of appRoutes) {
    test(`renders ${route.path === "/" ? "(home)" : route.path}`, async ({ page }) => {
      const errors = trackErrors(page);
      await page.goto(appUrl(route.path), { waitUntil: "domcontentloaded" });

      await expect(page).toHaveTitle(/CimaGen/i);
      await expect(page.locator("main")).toBeVisible();
      await expect
        .poll(
          () => page.locator("main").evaluate((el) => el.textContent?.trim().length ?? 0),
          { message: `main content rendered for ${route.path}`, timeout: 20_000 },
        )
        .toBeGreaterThan(40);

      expect(realErrors(errors), `page errors on ${route.path}`).toEqual([]);
    });
  }

  test("home lists every registered tool route", async ({ page }) => {
    const errors = trackErrors(page);
    await page.goto(appUrl("/"), { waitUntil: "domcontentloaded" });
    // Tool cards link to their routes; check a representative sample plus
    // the aggregate count from the catalog render.
    // <BrowserRouter basename="/cimagen/"> renders absolute prefixed hrefs.
    for (const p of ["/face-blur", "/html-to-image", "/bluearchive-logo"]) {
      await expect(
        page.locator(`main a[href="${appUrl(p)}"]:visible`).first(),
      ).toBeVisible();
    }
    const hrefs = await page
      .locator('main a[href^="/cimagen/"]:visible')
      .evaluateAll((nodes) =>
        nodes.map((node) => (node as HTMLAnchorElement).getAttribute("href") ?? ""),
      );
    // IN-06: this arm used to be `count >= appRoutes.length - 1`, which is a
    // cardinality claim. Measured against the built app the count sits at exactly
    // 29 with zero headroom, so a dropped card did fail it — while a card whose
    // href was *misspelled* kept the count at 29 and pointed at the 404 page.
    // Both directions are named now, and a duplicated card cannot hide behind a
    // set that collapses it.
    //
    // The anchors carry the router base, the registry does not, so one side is
    // un-prefixed before comparing. Getting this wrong is not a loud failure: the
    // first draft compared "/cimagen/face-blur" to "/face-blur", matched nothing,
    // and reported all 29 routes as unlinked — the one shape that made the mistake
    // visible rather than silently green.
    // A `main` card census is a *tool* census: the routes named in
    // `nonCatalogueRoutes` are product surfaces and are deliberately not cards.
    // Their way in is the footer, and `registry-drift.test.ts` refuses one that
    // stops being linked there, so dropping them here loses no reachability — it
    // only keeps this arm from demanding a card the page must not have.
    const expected = appRoutes
      .map((route) => route.path)
      .filter((p) => p !== "/" && !nonCatalogueRoutes.includes(p))
      .sort();
    const rendered = [...new Set(hrefs.map((href) => href.replace(/^\/cimagen\//, "/")))].sort();
    const unlinked = expected.filter((p) => !rendered.includes(p));
    const stray = rendered.filter((p) => !expected.includes(p));
    expect(unlinked, "registered routes with no visible card").toEqual([]);
    expect(stray, "visible links that match no registered route").toEqual([]);
    expect(
      hrefs.length,
      "one card per route — a duplicate href collapses in the set above",
    ).toBe(rendered.length);
    expect(realErrors(errors)).toEqual([]);
  });
});
