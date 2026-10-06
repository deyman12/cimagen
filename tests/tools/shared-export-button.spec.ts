import { expect, test, type Locator, type Page } from "@playwright/test";
import { appUrl, FIXTURES, realErrors, trackErrors } from "../helpers/app";

// PG-29: the export button is one owner (`src/shared/ui/ExportActionButton.tsx`).
// `export-button-single-source.test.ts` proves every surface folds through it and
// that no export-toned button is hand-written. This spec proves the two things only
// the browser can: that the disabled pair is now a *grey* control (bg-tertiary /
// text-tertiary) rather than the old faded accent, that a disabled control keeps
// full opacity (no `disabled:opacity-50`), and that the two tones and two sizes are
// really distinct at their surfaces — the converters' `lg` full-width CTA and the
// tertiary copy actions are not just different strings.

/** Resolve a CSS custom property to the same `rgb(...)` the button reports. */
function resolveVar(page: Page, name: string): Promise<string> {
  return page.evaluate((v) => {
    const probe = document.createElement("span");
    probe.style.color = `var(${v})`;
    document.body.appendChild(probe);
    const rgb = getComputedStyle(probe).color;
    probe.remove();
    return rgb;
  }, name);
}

const WHITE = "rgb(255, 255, 255)";

async function exportCard(page: Page, route: string): Promise<Locator> {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(appUrl(route), { waitUntil: "load" });
  await page.waitForSelector("h1");
  const card = page
    .locator("div.rounded-xl")
    .filter({ has: page.getByRole("heading", { name: "Export", exact: true }) })
    .first();
  await expect(card, `${route}: one export card`).toHaveCount(1);
  return card;
}

const backgroundOf = (button: Locator) =>
  button.evaluate((el) => getComputedStyle(el).backgroundColor);
const colorOf = (button: Locator) =>
  button.evaluate((el) => getComputedStyle(el).color);
const opacityOf = (button: Locator) =>
  button.evaluate((el) => getComputedStyle(el).opacity);

test.describe("PG-29 export button owner", () => {
  test("a disabled md primary is grey with full opacity, not a faded accent", async ({
    page,
  }) => {
    const errors = trackErrors(page);
    const card = await exportCard(page, "/advanced-cropper");
    const png = card.getByRole("button", { name: "PNG", exact: true });

    await expect(png, "disabled at rest (no image)").toBeDisabled();
    await expect(png).toHaveClass(/px-4 py-2 rounded-lg font-medium/);
    expect(
      await png.getAttribute("class"),
      "the class-driven label colour and the fade are gone",
    ).not.toMatch(/text-white|opacity-50/);
    await expect
      .poll(() => backgroundOf(png), { message: "disabled → bg-tertiary" })
      .toBe(await resolveVar(page, "--bg-tertiary"));
    await expect
      .poll(() => colorOf(png), { message: "disabled → text-tertiary label" })
      .toBe(await resolveVar(page, "--text-tertiary"));
    expect(await opacityOf(png), "disabled is expressed by colour, not opacity").toBe(
      "1",
    );

    await page.locator('input[type="file"]').first().setInputFiles(FIXTURES.smallImage);
    await expect(png, "a real image enables the export").toBeEnabled({
      timeout: 15_000,
    });
    await expect
      .poll(() => backgroundOf(png), { message: "enabled → accent fill" })
      .toBe(await resolveVar(page, "--color-primary-600"));
    await expect
      .poll(() => colorOf(png), { message: "enabled → white label" })
      .toBe(WHITE);

    expect(realErrors(errors), "no page errors driving the md primary").toEqual([]);
  });

  test("the converters' big CTA is the lg size and spans the card", async ({
    page,
  }) => {
    const errors = trackErrors(page);
    const card = await exportCard(page, "/app-icon-generator");
    const zip = card.getByRole("button", { name: "Download ZIP", exact: true });

    await expect(zip).toHaveClass(/px-6 py-3 rounded-xl font-semibold/);
    await expect(zip).toHaveClass(/\bw-full\b/);
    const box = await zip.boundingBox();
    const cardBox = await card.boundingBox();
    expect(box, "renders").not.toBeNull();
    expect(cardBox, "card renders").not.toBeNull();
    expect(
      box!.width,
      "full-width CTA fills the card minus its padding",
    ).toBeGreaterThan((cardBox?.width ?? 0) * 0.8);

    await page.locator('input[type="file"]').first().setInputFiles(FIXTURES.smallImage);
    await expect(zip, "upload enables the ZIP export").toBeEnabled({ timeout: 15_000 });
    await expect
      .poll(() => backgroundOf(zip), { message: "lg enabled → accent" })
      .toBe(await resolveVar(page, "--color-primary-600"));

    expect(realErrors(errors), "no page errors driving the lg CTA").toEqual([]);
  });

  test("the tertiary copy action and the accent download are distinct tones", async ({
    page,
  }) => {
    const errors = trackErrors(page);
    const card = await exportCard(page, "/color-palette-extractor");
    const copy = card.getByRole("button", { name: "Copy HEX list", exact: true });
    const download = card.getByRole("button", { name: "Download TXT", exact: true });

    await page.locator('input[type="file"]').first().setInputFiles(FIXTURES.smallImage);
    await expect(copy, "a real palette enables the copy action").toBeEnabled({
      timeout: 15_000,
    });

    const tertiary = await resolveVar(page, "--bg-tertiary");
    const accent = await resolveVar(page, "--color-primary-600");
    // Both are enabled at once: the secondary keeps its grey fill while the
    // primary turns accent — the two tones are real, not one string reused.
    expect(await backgroundOf(copy), "secondary stays grey when enabled").toBe(
      tertiary,
    );
    expect(await backgroundOf(download), "primary turns accent").toBe(accent);
    expect(await colorOf(copy), "secondary uses the readable text colour").not.toBe(
      await colorOf(download),
    );

    expect(realErrors(errors), "no page errors proving tone separation").toEqual([]);
  });
});
