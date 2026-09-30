import { expect, test, type Page } from "@playwright/test";
import { appUrl, FIXTURES, realErrors, trackErrors } from "../helpers/app";
import { expectDownload } from "../helpers/downloads";
import { uploadImage } from "../helpers/upload";

// D1 — the accessibility floor, driven against the built app. The floor is
// global CSS plus one app-shell live region, so these specs exercise real
// pages: a real Tab for the focus ring, a real emulated media state for
// reduced motion, and a MutationObserver on the real `[role=status]` region
// so a transient announcement (Processing... lasts one render) cannot be
// missed by polling.

/**
 * Records every text the live region ever holds. The region is mounted by
 * React after this init script runs, so poll for it on animation frames; from
 * then on the observer sees each mutation (the store's zero-width suffix
 * guarantees a repeat still mutates).
 */
const RECORDER_SCRIPT = `
  (() => {
    const texts = (window.__announcements = []);
    const attach = () => {
      const region = document.querySelector('[role="status"]');
      if (!region) { requestAnimationFrame(attach); return; }
      texts.push(region.textContent || "");
      new MutationObserver(() => texts.push(region.textContent || ""))
        .observe(region, { childList: true, characterData: true, subtree: true });
    };
    attach();
  })();
`;

function announcedTexts(page: Page): Promise<string[]> {
  return page.evaluate(
    () => (window as unknown as { __announcements: string[] }).__announcements,
  );
}

async function gotoDuotone(page: Page): Promise<void> {
  await page.goto(appUrl("/duotone-creator"));
  await expect(
    page.getByText("Duotone Generator", { exact: true }),
  ).toBeVisible();
}

test("keyboard focus draws the floor's ring; mouse focus does not", async ({
  page,
}) => {
  const errors = trackErrors(page);
  await gotoDuotone(page);

  await page.keyboard.press("Tab");
  const focused = await page.evaluate(() => {
    const el = document.activeElement as HTMLElement | null;
    if (!el) return null;
    const cs = getComputedStyle(el);
    return {
      tag: el.tagName,
      outlineStyle: cs.outlineStyle,
      outlineWidth: cs.outlineWidth,
      outlineOffset: cs.outlineOffset,
    };
  });
  expect(focused, "Tab lands on an element").not.toBeNull();
  expect(focused!.outlineStyle, "keyboard ring style").toBe("solid");
  expect(focused!.outlineWidth, "keyboard ring width").toBe("2px");
  expect(focused!.outlineOffset, "keyboard ring offset").toBe("2px");

  // :focus-visible, not :focus — a mouse click must not paint the ring.
  const toggle = page.getByRole("button", {
    name: /Switch to (dark|light) mode/,
  });
  await toggle.click();
  const clicked = await toggle.evaluate((el) => {
    const cs = getComputedStyle(el);
    return { outlineStyle: cs.outlineStyle, outlineWidth: cs.outlineWidth };
  });
  expect(
    `${clicked.outlineStyle} ${clicked.outlineWidth}`,
    "a clicked button stays ring-free",
  ).not.toBe("solid 2px");

  expect(realErrors(errors)).toEqual([]);
});

test("prefers-reduced-motion collapses animations and transitions", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await gotoDuotone(page);
  await expect(page.locator(".animate-fade-in").first()).toBeAttached();

  const metrics = await page.evaluate(() => {
    const toMs = (value: string): number =>
      value.endsWith("ms") ? parseFloat(value) : parseFloat(value) * 1000;
    const root = document.documentElement;
    // The shell adds this class for 350 ms on every theme switch; simulate the
    // window here so the probe does not race that timer.
    root.classList.add("theme-transition");
    const fade = document.querySelector(".animate-fade-in") as HTMLElement;
    return {
      fade: toMs(getComputedStyle(fade).animationDuration),
      themeHtml: toMs(getComputedStyle(root).transitionDuration.split(",")[0]!),
      body: toMs(getComputedStyle(document.body).transitionDuration.split(",")[0]!),
    };
  });

  expect(metrics.fade, "fade-in animation duration (ms)").toBeLessThan(1);
  expect(
    metrics.themeHtml,
    "theme transition on <html> (ms)",
  ).toBeLessThan(1);
  expect(metrics.body, "body colour transition (ms)").toBeLessThan(1);
});

test("a real export announces Exporting... and the download", async ({
  page,
}) => {
  const errors = trackErrors(page);
  await page.addInitScript(RECORDER_SCRIPT);
  await gotoDuotone(page);
  await uploadImage(page, FIXTURES.smallImage);

  // First debounce (150 ms) + render; the hidden export canvas must be drawn
  // before the export click is meaningful.
  await page.waitForFunction(
    () =>
      Array.from(document.querySelectorAll("canvas")).some(
        (canvas) => canvas.width > 0,
      ),
    undefined,
    { timeout: 30_000 },
  );

  await expectDownload(
    page,
    () => page.getByRole("button", { name: "PNG", exact: true }).click(),
    { extension: "png" },
  );

  await page.waitForFunction(
    () =>
      (window as unknown as { __announcements: string[] }).__announcements.some(
        (text) => text.includes("Download started:"),
      ),
    undefined,
    { timeout: 15_000 },
  );

  const texts = await announcedTexts(page);
  expect(
    texts.some((text) => text.includes("Exporting...")),
    "export start was announced",
  ).toBe(true);
  expect(
    texts.some((text) =>
      /Download started: duotone_original_small-image\.png/.test(text),
    ),
    "download was announced with its filename",
  ).toBe(true);

  expect(realErrors(errors)).toEqual([]);
});

test("a real processing run announces Processing...", async ({ page }) => {
  const errors = trackErrors(page);
  await page.addInitScript(RECORDER_SCRIPT);
  await gotoDuotone(page);

  const region = page.locator('[role="status"]');
  await expect(region, "the shell live region exists").toBeAttached();
  await expect(region).toHaveAttribute("aria-live", "polite");

  await uploadImage(page, FIXTURES.smallImage);
  await page.waitForFunction(
    () =>
      (window as unknown as { __announcements: string[] }).__announcements.some(
        (text) => text.includes("Processing..."),
      ),
    undefined,
    { timeout: 30_000 },
  );

  const texts = await announcedTexts(page);
  expect(
    texts.some((text) => text.includes("Processing...")),
    "the busy flag was announced",
  ).toBe(true);

  expect(realErrors(errors)).toEqual([]);
});
