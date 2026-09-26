import { expect, test } from "@playwright/test";
import { appRoutes } from "../../src/app/routes";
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
    const links = await page.locator('main a[href^="/cimagen/"]:visible').count();
    expect(links).toBeGreaterThanOrEqual(appRoutes.length - 1);
    expect(realErrors(errors)).toEqual([]);
  });
});
