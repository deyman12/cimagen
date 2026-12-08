import { expect, test } from "@playwright/test";
import { appUrl } from "../helpers/app";

// The app shell is precached by a generated service worker
// (scripts/generateServiceWorker.js): after one online visit the home page
// and every tool route — visited or not — must load with the network off,
// because the precache carries every route stub and the whole bundle.
// Before the worker existed the shell was HTTP-cache luck, so this spec is
// the behavioural half of docs/offline.md's first guarantee; the unit suite
// (tests/unit/service-worker.test.ts) pins what the precache contains.
//
// The network is killed with route interception rather than the browser's
// offline emulation, for the same reason the recovery specs inject their
// failures this way: every request — the page's and the worker's own —
// fails deterministically, and a probe fetch can only succeed once the
// worker is really answering, which is the condition the assertions below
// actually depend on. (The controller flag becomes visible slightly
// before navigation routing follows it, so asserting immediately after
// the flag would race the hand-off.)

test.describe("offline app shell", () => {
  test("home and an unvisited tool route load with the network off", async ({
    page,
    context,
  }) => {
    test.setTimeout(180_000);
    await page.goto(appUrl("/"));
    await expect(page.locator("#tool-search")).toBeVisible();

    // Registration happens on window load; the worker then has to install
    // (precache) and claim the page before it can answer for it.
    await page.waitForFunction(async () => {
      if (!navigator.serviceWorker?.controller) return false;
      const names = await caches.keys();
      const shell = names.find((name) => name.startsWith("cimagen-shell-"));
      if (!shell) return false;
      const cache = await caches.open(shell);
      return (await cache.keys()).length > 100;
    });

    await context.route("**/*", (route) => route.abort());

    // Readiness, proven rather than assumed: with every network request
    // aborted, a fetch of the app bundle under a cache-busting query can
    // only succeed out of the shell cache (the worker matches precached
    // URLs ignoring the query). One success could be a flicker of the
    // storage backend becoming readable, so the worker has to answer
    // three probes in a row before the assertions lean on it.
    let answered = 0;
    await expect
      .poll(
        async () => {
          const ok = await page.evaluate(async () => {
            const src = document.querySelector<HTMLScriptElement>(
              "script[type=module]",
            )?.src;
            if (!src) return false;
            try {
              const response = await fetch(`${src}?swprobe=${Math.random()}`);
              return response.ok;
            } catch {
              return false;
            }
          });
          answered = ok ? answered + 1 : 0;
          return answered;
        },
        { message: "the worker answers bundle fetches from its cache", timeout: 60_000 },
      )
      .toBeGreaterThanOrEqual(3);

    await page.reload();
    await expect(
      page.locator("#tool-search"),
      "the home page reloads from the shell cache",
    ).toBeVisible();

    // This route was never visited in the session, so no runtime caching
    // can explain it loading: only the precached stub and bundle can.
    await page.goto(appUrl("/duotone-creator"));
    await expect(page).toHaveTitle(/Duotone Image Creator/);
    await expect(
      page.locator("main"),
      "the unvisited route renders offline",
    ).not.toBeEmpty();

    await context.unrouteAll({ behavior: "wait" });
  });
});
