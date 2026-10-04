import { expect, test, type Page } from "@playwright/test";
import { appRoutes } from "../../src/app/routes";
import { appUrl, FIXTURES, realErrors, trackErrors } from "../helpers/app";
import { uploadImage } from "../helpers/upload";

// IN-07 — the mobile floor, asserted against the built app at the two widths
// the roadmap names: ~390x844 (phone) and ~768x1024 (tablet). The >=1280 shape
// is a different layout (the 420 px rail) and is deliberately not claimed here.
//
// Five claims, each measured by reports/83 before it was written:
//   1. the document never scrolls sideways
//   2. no control sits mostly off-screen
//   3. every visible target is >= 24x24 CSS px (WCAG 2.5.8 Target Size
//      Minimum), with the exceptions that recommendation lists
//   4. a `.truncate` block is not cut off below readable width
//   5. after a real upload, the filename the app shows is not cut off
//
// Claim 4 leaves the prose option descriptions alone on purpose: `CreatorSelect`
// clips its description at every width — 145 px in the desktop rail, 263 px on a
// phone — so that is EV-145's open item, not a mobile break.

const WIDTHS = [390, 768] as const;
const FLOOR_PX = 200;

type Violation = { claim: string; detail: string };
type Floor = { violations: Violation[]; interactive: number };

const FLOOR_PROBE = (floorPx: number): Floor => {
  const VW = window.innerWidth;
  const violations: Violation[] = [];
  const say = (el: Element, suffix = ""): string => {
    const r = el.getBoundingClientRect();
    const cls = String(el.getAttribute("class") ?? "").split(/\s+/).slice(0, 4).join(".");
    const txt = (el.textContent ?? "").trim().replace(/\s+/g, " ").slice(0, 32);
    return `<${el.tagName.toLowerCase()}${cls ? ` class="${cls}"` : ""}> ${Math.round(r.width)}x${Math.round(r.height)} "${txt}"${suffix}`;
  };
  const shown = (el: Element): boolean => {
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) return false;
    const cs = getComputedStyle(el);
    if (cs.display === "none" || cs.visibility === "hidden") return false;
    if (parseFloat(cs.opacity) === 0) return false;
    return !el.closest(".sr-only");
  };

  // Claim 1.
  const de = document.documentElement;
  if (de.scrollWidth > VW + 2) {
    violations.push({
      claim: "overflow",
      detail: `documentElement.scrollWidth ${de.scrollWidth} > viewport ${VW}`,
    });
  }

  const SELECTOR =
    'a[href],button,input,select,textarea,summary,[role="button"],[role="tab"],[role="checkbox"],[role="switch"],[role="slider"]';
  let interactive = 0;
  for (const el of Array.from(document.querySelectorAll(SELECTOR))) {
    if (!(el instanceof HTMLElement) && !(el instanceof SVGElement)) continue;
    if (!shown(el)) continue;
    interactive += 1;
    const r = el.getBoundingClientRect();
    const cs = getComputedStyle(el);

    // Claim 2 — the visible share of the box, within the layout viewport.
    const visible = Math.min(r.right, VW) - Math.max(r.left, 0);
    if (visible < r.width * 0.6) {
      violations.push({ claim: "offscreen", detail: say(el, ` at x${Math.round(r.left)}`) });
    }

    // Claim 3. Exclusions, each one a measured shape rather than a guess:
    //  - `input[type=file]`: the pickers are 1x1 on purpose; the dropzone or
    //    the sibling button is the target (IN-03 owns that architecture).
    //  - a raw checkbox/radio: its `<label>` is the clickable region, so the
    //    label's box is the target WCAG measures.
    //  - a childless prose link: the WCAG 2.5.8 Inline exception.
    if (el instanceof HTMLInputElement && el.type === "file") continue;
    let target: Element = el;
    if (
      el instanceof HTMLInputElement &&
      (el.type === "checkbox" || el.type === "radio")
    ) {
      target = el.closest("label") ?? el;
    }
    // A childless link that occupies one line box is prose, not a control. The
    // footer credit and the home "Share it on GitHub Issues" sentence are
    // blockified flex items, so computed `display: inline` is not the test.
    if (
      el instanceof HTMLAnchorElement &&
      el.children.length === 0 &&
      r.height <= parseFloat(cs.fontSize) * 1.5
    ) {
      continue;
    }
    const box = target.getBoundingClientRect();
    if (Math.min(box.width, box.height) < 24) {
      violations.push({
        claim: "tap",
        detail: say(el, ` target ${Math.round(box.width)}x${Math.round(box.height)}`),
      });
    }
  }

  // Claim 4 — a threshold read off the two measured clusters, not off taste:
  // every width the census found broken sits at 23-129 px, while every clipped
  // case it accepted (the `CreatorSelect` description line, open as EV-145) is
  // >= 263 px even on a phone. So the breach is *clipped and below the gap*,
  // and a short label that is not cut ("duotone-preview" at 111 px) is no
  // breach at all.
  for (const el of Array.from(document.querySelectorAll(".truncate"))) {
    const text = (el.textContent ?? "").trim();
    if (!text || !shown(el)) continue;
    if (el.scrollWidth > el.clientWidth + 1 && el.clientWidth < floorPx) {
      violations.push({
        claim: "clip",
        detail: say(el, ` shows ${el.clientWidth} of ${el.scrollWidth}`),
      });
    }
  }

  return { violations, interactive };
};

async function readFloor(page: Page): Promise<Floor> {
  return page.evaluate(FLOOR_PROBE, FLOOR_PX);
}

async function openRoute(page: Page, path: string, width: number): Promise<void> {
  await page.setViewportSize({ width, height: width === 390 ? 844 : 1024 });
  await page.goto(appUrl(path), { waitUntil: "domcontentloaded" });
  await expect
    .poll(
      () => page.locator("main").evaluate((el) => el.textContent?.trim().length ?? 0),
      { message: `main rendered for ${path}`, timeout: 20_000 },
    )
    .toBeGreaterThan(40);
  await page.waitForTimeout(800);
}

test.describe("mobile floor", () => {
  test("the probe fires on injected breaks and rests on a clean baseline (EV-072)", async ({
    page,
  }) => {
    const errors = trackErrors(page);
    await openRoute(page, "/", 390);
    const baseline = await readFloor(page);
    expect(baseline.interactive, "the probe must see controls").toBeGreaterThan(4);
    expect(baseline.violations, "home @390 must be clean before an injection proves anything").toEqual([]);

    await page.evaluate(() => {
      const wide = document.createElement("div");
      wide.style.cssText = "width:2000px;height:8px";
      document.body.appendChild(wide);

      const tiny = document.createElement("button");
      tiny.style.cssText = "width:12px;height:12px";
      tiny.textContent = "t";
      document.body.appendChild(tiny);

      const far = document.createElement("button");
      far.style.cssText = "position:absolute;left:1500px;top:0;width:60px;height:60px";
      far.textContent = "f";
      document.body.appendChild(far);

      const cut = document.createElement("div");
      cut.className = "truncate";
      cut.style.cssText = "width:120px";
      cut.textContent = "a narrow truncating label";
      document.body.appendChild(cut);

      // Both limbs of the checkbox rule: the label is the measured target, so a
      // 40x12 label is a breach (1) and a 200x30 label is not (0), even though
      // the raw input inside each is the same 13x13 box.
      const mkCheck = (w: number, h: number): void => {
        const label = document.createElement("label");
        label.style.cssText = `display:flex;width:${w}px;height:${h}px`;
        const box = document.createElement("input");
        box.type = "checkbox";
        label.appendChild(box);
        document.body.appendChild(label);
      };
      mkCheck(40, 12);
      mkCheck(200, 30);
    });

    const after = await readFloor(page);
    const claims = after.violations.map((v) => v.claim);
    expect(claims, "a 2000px row must read as page overflow").toContain("overflow");
    expect(claims, "an off-screen button must read as unreachable").toContain("offscreen");
    expect(claims, "a 120px truncating label must read as clipped").toContain("clip");
    expect(
      after.violations.filter((v) => v.claim === "tap").map((v) => v.detail),
      "only the 12px-button and the 12px-label breaches are taps",
    ).toEqual([
      expect.stringContaining("12x12"),
      expect.stringContaining("target 40x12"),
    ]);

    expect(realErrors(errors)).toEqual([]);
  });

  for (const route of appRoutes) {
    for (const width of WIDTHS) {
      test(`${route.path} @ ${width}`, async ({ page }) => {
        const errors = trackErrors(page);
        await openRoute(page, route.path, width);

        const floor = await readFloor(page);
        expect(floor.interactive, `${route.path} @${width} must expose controls to the probe`).toBeGreaterThan(
          4,
        );
        expect(
          floor.violations.map((v) => `${v.claim}: ${v.detail}`),
          `${route.path} @${width} breaches the mobile floor`,
        ).toEqual([]);

        expect(realErrors(errors)).toEqual([]);
      });
    }
  }

  // Claim 5 — the phone break the census found on the upload leg: a preview
  // header (or a PDF queue row) that squeezes the user's own filename down to
  // 23 px. Measured at 390 only, because the fix is `max-sm`.
  const FILENAME_ROUTES = [
    "/image-to-ansi-art",
    "/image-to-ascii",
    "/image-to-emoji-mosaic",
    "/pdf-converter",
  ];
  for (const route of FILENAME_ROUTES) {
    test(`${route} shows the uploaded filename whole @ 390`, async ({ page }) => {
      const errors = trackErrors(page);
      await openRoute(page, route, 390);
      await uploadImage(page, FIXTURES.smallImage);

      const name = page.getByText("small-image.png", { exact: true }).first();
      await expect(name, `${route} renders the uploaded filename`).toBeVisible({
        timeout: 30_000,
      });

      const box = await name.evaluate((el) => ({
        client: el.clientWidth,
        scroll: el.scrollWidth,
      }));
      expect(
        box.scroll,
        `${route} cuts the filename at ${box.client}px: ${JSON.stringify(box)}`,
      ).toBeLessThanOrEqual(box.client + 1);

      expect(realErrors(errors)).toEqual([]);
    });
  }
});
