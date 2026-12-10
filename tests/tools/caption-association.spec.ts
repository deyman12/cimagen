import { expect, test, type Page } from "@playwright/test";
import { appRoutes } from "../../src/app/routes";
import { appUrl } from "../helpers/app";

/**
 * PG-36 — every caption in the app names something, measured on the rendered
 * surface of every route.
 *
 * The defect was not missing labels: it was captions that attached to nothing.
 * 46 `<label>` elements in 29 files painted words above a control while the
 * accessibility tree saw an unnamed control under an inert piece of text — 69
 * rendered instances across ~30 routes, because the highest-leverage one was a
 * shared `<CreatorSelect>` caption that every route inherited. A source-regex
 * guard cannot own that: JSX is not text-regex shape (`ColorField.tsx` has the
 * word `<label>` in a docblock), and the real question is what the browser
 * associates, not what the file spells. So this census asks the DOM the three
 * questions PG-36 broke, once per route:
 *
 *   1. is there a `<label>` attached to nothing (no `for`, no wrapped control)?
 *   2. is there a control exposed to AT with no *caption* — where a
 *      `placeholder` alone does not count, because it names the example, not
 *      the field ("images.pdf" is not "Filename")?
 *   3. is there a `role="group"`/`fieldset` — a set of toggle buttons, a
 *      gallery, a locked layer — with no name at all?
 *
 * Membership is read from `src/app/routes.ts`, never curated here (the PG-30
 * lesson: a census keyed on names goes blind the day a route is added). A route
 * that exists is a route that gets asked.
 *
 * Scope limit, stated so it is not mistaken for more: this is the default-state
 * census. Controls that only appear after an upload or after adding a layer are
 * not rendered here — those flows have their own name-based assertions in the
 * per-tool specs.
 */

const ROUTES = appRoutes.map((route) => route.path);

/** The measured population of the registry at the time this guard was written. */
const ROUTE_COUNT = 52;

type Census = {
  deadLabels: string[];
  uncaptioned: string[];
  unnamedGroups: string[];
  labels: number;
  controls: number;
  groups: number;
};

/**
 * One page evaluation, three questions. Runs in the browser, so it uses the DOM
 * association APIs directly: `el.labels` (which covers both `for` and wrapping),
 * `aria-labelledby` resolved against the document, and `getClientRects()` to
 * skip the `display:none` file inputs that the upload buttons drive — those are
 * not in the accessibility tree and are not defects.
 */
async function census(page: Page): Promise<Census> {
  return page.evaluate(() => {
    const visible = (el: Element) => el.getClientRects().length > 0;
    const hiddenFromAt = (el: Element) =>
      el.getAttribute("aria-hidden") === "true" ||
      el.getAttribute("tabindex") === "-1" ||
      (el as HTMLInputElement).type === "hidden" ||
      !visible(el);
    const captionText = (el: Element) =>
      (el.textContent ?? "").replace(/\s+/g, " ").trim();
    /** A referenced node that is absent names nothing; it must not echo back. */
    const namesBy = (idList: string | null) =>
      idList !== null &&
      idList
        .split(/\s+/)
        .some((id) => {
          const target = document.getElementById(id);
          return target !== null && captionText(target) !== "";
        });

    const labels = [...document.querySelectorAll("main label")];
    const deadLabels = labels
      .filter(
        (el) =>
          !(el as HTMLLabelElement).htmlFor &&
          !el.querySelector("input, textarea, select"),
      )
      .map((el) => `"${captionText(el).slice(0, 40)}"`);

    const controls = [
      ...document.querySelectorAll("main input, main textarea, main select"),
    ].filter((el) => !hiddenFromAt(el));
    const uncaptioned = controls
      .filter((el) => {
        const html = el as HTMLInputElement;
        if ([...(html.labels ?? [])].some((cap) => captionText(cap) !== "")) {
          return false;
        }
        if (namesBy(el.getAttribute("aria-labelledby"))) {
          return false;
        }
        return (el.getAttribute("aria-label") ?? "").trim() === "";
      })
      .map(
        (el) =>
          `<${el.tagName.toLowerCase()} type=${
            (el as HTMLInputElement).type ?? ""
          }>${el.id ? `#${el.id}` : ""}`,
      );

    const groups = [
      ...document.querySelectorAll('main [role="group"], main fieldset'),
    ].filter(visible);
    const unnamedGroups = groups
      .filter((el) => {
        const legend = el.querySelector("legend");
        if (legend && captionText(legend) !== "") return false;
        if (namesBy(el.getAttribute("aria-labelledby"))) return false;
        return (el.getAttribute("aria-label") ?? "").trim() === "";
      })
      .map(
        (el) =>
          `${el.tagName.toLowerCase()}${
            el.getAttribute("role") ? `[role=${el.getAttribute("role")}]` : ""
          } of ${el.querySelectorAll("button").length} buttons`,
      );

    return {
      deadLabels,
      uncaptioned,
      unnamedGroups,
      labels: labels.length,
      controls: controls.length,
      groups: groups.length,
    };
  });
}

async function openRoute(page: Page, route: string): Promise<void> {
  await page.goto(appUrl(route), { waitUntil: "domcontentloaded" });
  // The route body is a lazy chunk; the page title it renders through
  // `ToolPageLayout` is the mount signal. Without it the census reads the empty
  // shell and reports a clean app — which is exactly the false green the
  // population arm below exists to catch.
  await expect(page.locator("main h1"), `${route} mounts its page`).toBeVisible({
    timeout: 20_000,
  });
  await expect(page.locator("main")).toBeVisible();
}

test("the route registry this census walks is the whole app", () => {
  expect(ROUTES.length, "routes in src/app/routes.ts").toBe(ROUTE_COUNT);
});

for (const route of ROUTES) {
  test(`captions name something — ${route}`, async ({ page }) => {
    await openRoute(page, route);
    const result = await census(page);

    expect(result.deadLabels, `${route}: <label> attached to nothing`).toEqual(
      [],
    );
    expect(result.uncaptioned, `${route}: control with no caption`).toEqual([]);
    expect(result.unnamedGroups, `${route}: group with no name`).toEqual([]);
  });
}

/**
 * The arms above fail on a violation; they cannot fail on an empty census.
 * This pins what the walk actually sees, so a route that mounts late (or a
 * registry that stops matching the scraper) shows up as a shrinking population
 * rather than as silence.
 */
test("the census sees the app's caption population", async ({ page }) => {
  const rows: { route: string; labels: number; controls: number; groups: number }[] =
    [];

  for (const route of ROUTES) {
    await openRoute(page, route);
    const seen = await census(page);
    rows.push({
      route,
      labels: seen.labels,
      controls: seen.controls,
      groups: seen.groups,
    });
  }

  const table = rows
    .map((row) => `${row.route}: ${row.labels} / ${row.controls} / ${row.groups}`)
    .join("\n");

  // A route that paints no form until intake is a product decision, not a
  // missing caption — but it has to be named here, or the walk can quietly
  // shrink to nothing and still report zero violations.
  const EMPTY_ON_PURPOSE = [
    "/metadata-viewer", // reads EXIF from the file; owns no settings panel
    "/wasted-creator", // controls appear once the base image is in
    "/heic-to-jpg", // decodes the file; owns no settings panel — its format choice is the export card's buttons
    "/meme-generator", // the layer editor mounts with the first image
    "/storage-model", // a byte report: its only affordances are buttons and links
  ];
  expect(
    rows.filter((row) => !row.labels && !row.controls && !row.groups).map((r) => r.route),
    `routes the census read as empty:\n${table}`,
  ).toEqual(EMPTY_ON_PURPOSE);

  // 129 captions / 132 controls, one of each fewer than before: the default
  // background-removal tier is now DeepLab (`deeplab-single`), and QB-2 hides
  // Edge Tolerance where no colour-distance term reads it, so that slider's
  // caption and input are gone from the first render. The drop is the
  // deliberate hiding of a dead control, named here rather than absorbed by a
  // rounder number.
  expect(
    rows.reduce((sum, row) => sum + row.labels, 0),
    `captions seen app-wide:\n${table}`,
  ).toBeGreaterThanOrEqual(129);
  expect(
    rows.reduce((sum, row) => sum + row.controls, 0),
    `controls seen app-wide:\n${table}`,
  ).toBeGreaterThanOrEqual(132);
  expect(
    rows.reduce((sum, row) => sum + row.groups, 0),
    `groups seen app-wide:\n${table}`,
  ).toBeGreaterThanOrEqual(17);
});

test("the census is a detector, not an empty loop", async ({ page }) => {
  await openRoute(page, "/image-to-ascii");
  const before = await census(page);
  expect(before.deadLabels, "clean page, arm 1").toEqual([]);

  // Plant the pre-PG-36 shape: a bare caption, an unnamed control, a nameless
  // group. Each arm must report exactly what was planted.
  await page.evaluate(() => {
    const host = document.querySelector("main")!;
    const dead = document.createElement("label");
    dead.textContent = "Planted caption";
    const bare = document.createElement("input");
    bare.type = "text";
    bare.placeholder = "Placed, not named";
    const group = document.createElement("div");
    group.setAttribute("role", "group");
    const button = document.createElement("button");
    button.textContent = "Planted toggle";
    group.append(button);
    host.append(dead, bare, group);
  });

  const after = await census(page);
  expect(
    after.deadLabels,
    "arm 1 sees a caption attached to nothing",
  ).toContain('"Planted caption"');
  expect(
    after.uncaptioned,
    "arm 2 sees a control whose only name is a placeholder",
  ).toContain("<input type=text>");
  expect(after.unnamedGroups, "arm 3 sees a group with no name").toEqual([
    expect.stringContaining("of 1 buttons"),
  ]);
});
