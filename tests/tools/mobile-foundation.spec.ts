import { expect, test, type Page } from "@playwright/test";
import { appRoutes } from "../../src/app/routes";
import { appUrl, FIXTURES, realErrors, trackErrors } from "../helpers/app";
import { uploadImage } from "../helpers/upload";

// IN-07 — the mobile floor, asserted against the built app at the two widths
// the roadmap names: ~390x844 (phone) and ~768x1024 (tablet). The >=1280 shape
// is a different layout (the 420 px rail) and is deliberately not claimed here.
//
// Six claims, five measured by reports/83 before they were written and the
// sixth by PG-25 on the way to ruling the flake out:
//   1. the document never scrolls sideways
//   2. no control sits mostly off-screen
//   3. every visible target is >= 24x24 CSS px (WCAG 2.5.8 Target Size
//      Minimum), with the exceptions that recommendation lists
//   4. a `.truncate` block is not cut off below readable width
//   5. after a real upload, the filename the app shows is not cut off
//   6. a control hidden by opacity is not left in the tab order (PG-25)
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

  // Claim 6 — a control the page hides from the eye and the mouse must be hidden
  // from the keyboard too. `opacity: 0` is presentation only: it leaves the
  // element a real tab stop and a node in the accessibility tree, so Tab lands on
  // a button nobody can see. Measured on the built app before the fix: 135 closed
  // `CreatorSelect` options across the 16 routes that render a select (21 on
  // `/image-to-pixel` alone), plus the home page's "Back to top". `inert` — like
  // `display:none` and `visibility:hidden` — is
  // what removes a subtree from all three, and an opacity read cannot tell the
  // two apart, so this claim tests the `inert` ancestry as well as the chain.
  const opacityChain = (el: Element): number | null => {
    let node: Element | null = el;
    let value = 1;
    while (node) {
      const cs = getComputedStyle(node);
      if (cs.display === "none" || cs.visibility === "hidden") return null;
      value *= parseFloat(cs.opacity);
      node = node.parentElement;
    }
    return value;
  };
  for (const el of Array.from(document.querySelectorAll(SELECTOR))) {
    if ((el as HTMLElement).tabIndex < 0) continue;
    if ("disabled" in el && (el as { disabled?: unknown }).disabled === true) continue;
    if (el.closest("[inert]")) continue;
    const alpha = opacityChain(el);
    if (alpha !== null && alpha < 0.01) {
      violations.push({ claim: "hiddenstop", detail: say(el) });
    }
  }

  return { violations, interactive };
};

async function readFloor(page: Page): Promise<Floor> {
  return page.evaluate(FLOOR_PROBE, FLOOR_PX);
}

/**
 * The floor, sampled until two consecutive reads agree. The shell's mount fade
 * is `fadeIn 0.3s` (`src/index.css:169`) and the probe's `shown()` reads opacity,
 * so one read taken on arrival measures the animation, not the layout. Measured
 * on the built app across all 33 routes: the reading stops moving at 324 ms
 * (p50) after the paint poll, max 649 ms — which is what the fixed 800 ms sleep
 * this replaces was tuned against. Polling the state instead of sleeping means a
 * loaded machine boots faster and a contended one waits longer, instead of the
 * contended one red.
 */
async function settledFloor(page: Page): Promise<Floor> {
  let previous = "";
  for (let round = 0; round < 8; round += 1) {
    await page.waitForTimeout(120);
    const floor = await readFloor(page);
    const json = JSON.stringify(floor);
    if (json === previous) return floor;
    previous = json;
  }
  return JSON.parse(previous) as Floor;
}

/** The second width of the matrix: no `goto`, only a viewport change. */
async function resizeTo(page: Page, width: number): Promise<Floor> {
  await page.setViewportSize({ width, height: 1024 });
  return settledFloor(page);
}

async function openRoute(page: Page, path: string, width: number): Promise<Floor> {
  await page.setViewportSize({ width, height: width === 390 ? 844 : 1024 });
  await page.goto(appUrl(path), { waitUntil: "domcontentloaded" });
  await expect
    .poll(
      () => page.locator("main").evaluate((el) => el.textContent?.trim().length ?? 0),
      { message: `main rendered for ${path}`, timeout: 20_000 },
    )
    .toBeGreaterThan(40);
  // Fonts are layout input, and the shell's font bill is 2,246,612 bytes: a
  // `.truncate` box is only comparable once they are real. Wait for the state.
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  return settledFloor(page);
}

test.describe("mobile floor", () => {
  test("the probe fires on injected breaks and rests on a clean baseline (EV-072)", async ({
    page,
  }) => {
    const errors = trackErrors(page);
    const baseline = await openRoute(page, "/", 390);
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

      // Claim 6's mutant, and its control. A button in an `opacity:0` box is a
      // real tab stop, so the probe must name it; the same box with `inert` is
      // exactly what the owner now ships, so it must stay clean. Without the
      // second limb the claim could only ever say "anything hidden is a breach",
      // which is the opposite of the fix it is supposed to guard.
      const mkHidden = (inert: boolean): void => {
        const box = document.createElement("div");
        box.style.cssText = "opacity:0";
        if (inert) box.setAttribute("inert", "");
        const b = document.createElement("button");
        b.textContent = inert ? "inert-hidden-stop" : "visible-to-tab";
        box.appendChild(b);
        document.body.appendChild(box);
      };
      mkHidden(false);
      mkHidden(true);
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
    expect(
      after.violations.filter((v) => v.claim === "hiddenstop").map((v) => v.detail),
      "claim 6 names the opacity-hidden stop and lets the inert one go",
    ).toEqual([expect.stringContaining("visible-to-tab")]);

    expect(realErrors(errors)).toEqual([]);
  });

  // One boot per route, both widths. Measured on the built app: for all 33
  // routes the floor sampled after `setViewportSize` from the other width is
  // byte-equal to the floor of a fresh boot at that width, and nothing in `src/`
  // reads `innerWidth` or `matchMedia` — the two widths are CSS media queries,
  // so a resize really is the same layout. That halves the spec's page loads
  // (66 → 33) and its font bills, which is the load this row is about.
  for (const route of appRoutes) {
    test(`${route.path} @ ${WIDTHS.join(" + ")}`, async ({ page }) => {
      const errors = trackErrors(page);
      for (const [index, width] of WIDTHS.entries()) {
        const floor =
          index === 0
            ? await openRoute(page, route.path, width)
            : await resizeTo(page, width);
        expect(floor.interactive, `${route.path} @${width} must expose controls to the probe`).toBeGreaterThan(
          4,
        );
        expect(
          floor.violations.map((v) => `${v.claim}: ${v.detail}`),
          `${route.path} @${width} breaches the mobile floor`,
        ).toEqual([]);
      }

      expect(realErrors(errors)).toEqual([]);
    });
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
