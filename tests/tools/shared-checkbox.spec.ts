import { expect, test, type Locator, type Page } from "@playwright/test";
import { appUrl, realErrors, trackErrors, FIXTURES } from "../helpers/app";
import { uploadImage } from "../helpers/upload";

/**
 * IN-01 `shared/ui/CreatorCheckbox` — the rendered contract of the control that
 * seven per-feature `*Checkbox.tsx` files used to sit in front of.
 *
 * The unit file (`tests/unit/checkbox-single-source.test.ts`) proves each wrapper
 * was a pure spread and that it rendered byte-identical markup to the shared
 * control. That is equivalence with the *past*. What only this layer can prove is
 * that the consumers still reach the control through the app, at the routes where
 * people actually use it:
 *
 * 1. each checkbox is reachable **by the sentence it shows** — a `<label>` wrapping
 *    an `sr-only` input takes its accessible name from both the label text and the
 *    description, so a person clicking either half of that sentence toggles it;
 * 2. it **reports its state** in both directions;
 * 3. the state lives in **the app**, not in the DOM — the input is controlled by
 *    `settings[key]`, so a sibling interaction that re-renders the card would snap
 *    an unwired checkbox back to unchecked. That leg is what a dropped `onChange`
 *    would fail, and no amount of markup comparison catches it;
 * 4. at `image-to-ascii`, the value provably reaches the **renderer**: the
 *    on-screen text changes when "Invert output" flips, because `invert` is part of
 *    the render option object the effect depends on (`useAsciiRenderer.ts:32,85`).
 *
 * Five routes are asserted for the name/state contract because that is what the
 * deletion touched; the two migrated routes already driven by pre-existing oracles
 * (`lowres.spec.ts` "Add blur", `shared-number-field.spec.ts` "Preserve aspect
 * ratio") are not re-asserted here.
 */

type Site = { label: string; description: string };

const ROUTES: Array<{ path: string; sites: Site[] }> = [
  {
    path: "/color-palette-extractor",
    sites: [
      {
        label: "Show percentage labels",
        description:
          "Display the estimated image coverage for each extracted color swatch.",
      },
    ],
  },
  {
    path: "/image-to-ansi-art",
    sites: [
      {
        label: "Optimize escape codes",
        description:
          "Minimize repeated ANSI sequences for cleaner terminal output.",
      },
      {
        label: "Add reset at end",
        description:
          "Append a final reset code to avoid leaking styles into later terminal text.",
      },
      {
        label: "Trim empty rows",
        description:
          "Remove unused blank lines after rendering to tighten the output height.",
      },
    ],
  },
  {
    path: "/image-to-ascii",
    sites: [
      {
        label: "Fix scaling",
        description:
          "Mimic the Python tool behavior that doubles width to compensate for character aspect ratio.",
      },
      {
        label: "Invert output",
        description: "Flip dark and light areas before character mapping.",
      },
      {
        label: "Sort charset",
        description:
          "Sort the provided characters by measured glyph brightness before rendering.",
      },
      {
        label: "Color preview",
        description:
          "Render per-character image color in the preview and exported image formats.",
      },
    ],
  },
  {
    path: "/image-to-line-art",
    sites: [
      {
        label: "Invert mode",
        description:
          "Swap foreground and background line values for negative-style output.",
      },
      {
        label: "Auto contrast",
        description:
          "Normalize grayscale range before edge detection for more balanced line extraction.",
      },
    ],
  },
  {
    path: "/image-to-pixel",
    sites: [
      {
        label: "Show Grid",
        description:
          "Draw a faint grid over the preview and pixel PNG export when enabled.",
      },
    ],
  },
];

/** The control addressed by the whole sentence a person reads. */
const checkboxOf = (page: Page, site: Site): Locator =>
  page.getByRole("checkbox", { name: `${site.label} ${site.description}` });

/** The click a person actually makes: on the words, not on the hidden input. */
const wordsOf = (page: Page, site: Site): Locator =>
  page.getByText(site.label, { exact: true });

/**
 * Look a migrated site up by the route and label it is documented to have, so
 * the two behaviour tests below name what they drive instead of counting into a
 * table. It throws if that checkbox stops existing, which is the point.
 */
function siteAt(path: string, label: string): Site {
  const site = ROUTES.find((entry) => entry.path === path)?.sites.find(
    (entry) => entry.label === label,
  );
  if (!site) throw new Error(`${path} no longer renders a "${label}" checkbox`);
  return site;
}

const ASCII_INVERT = siteAt("/image-to-ascii", "Invert output");
const ASCII_SORT = siteAt("/image-to-ascii", "Sort charset");

test.describe("shared CreatorCheckbox at the five migrated routes", () => {
  ROUTES.forEach(({ path, sites }) => {
    test(`${path} names each checkbox by its own sentence and toggles both ways`, async ({
      page,
    }) => {
      const errors = trackErrors(page);
      await page.goto(appUrl(path));

      // One checkbox per migrated site — a lost or duplicated control changes
      // this count, and it is measured against the route, not the component.
      await expect(
        page.getByRole("checkbox"),
        `${path} renders exactly the migrated sites`,
      ).toHaveCount(sites.length);

      for (const site of sites) {
        const box = checkboxOf(page, site);
        await expect(box, `${site.label} resolves by its full sentence`).toHaveCount(
          1,
        );

        const before = await box.isChecked();
        await wordsOf(page, site).click();
        await expect(box).toBeChecked({ checked: !before });

        await wordsOf(page, site).click();
        await expect(box).toBeChecked({ checked: before });
      }

      expect(realErrors(errors)).toEqual([]);
    });
  });

  test("the value is held by the app, not by the DOM", async ({ page }) => {
    const errors = trackErrors(page);
    await page.goto(appUrl("/image-to-ascii"));
    const invert = checkboxOf(page, ASCII_INVERT);
    const sibling = checkboxOf(page, ASCII_SORT);

    const startState = await invert.isChecked();
    await wordsOf(page, ASCII_INVERT).click();
    await expect(invert).toBeChecked({ checked: !startState });

    // A DOM-only flip would look identical up to here. Clicking a *different*
    // checkbox re-renders the card from `settings`; because the input is
    // controlled by `settings.invert`, an unwired `onChange` would resurrect the
    // stale value now.
    const siblingStart = await sibling.isChecked();
    await wordsOf(page, ASCII_SORT).click();
    await expect(sibling).toBeChecked({ checked: !siblingStart });
    await expect(
      invert,
      "the first setting survived a re-render of the card",
    ).toBeChecked({ checked: !startState });

    // Clean up: put both settings back so this test leaves no state behind.
    await wordsOf(page, ASCII_INVERT).click();
    await wordsOf(page, ASCII_SORT).click();
    await expect(invert).toBeChecked({ checked: startState });

    expect(realErrors(errors)).toEqual([]);
  });

  test("flipping the checkbox reaches the renderer", async ({ page }) => {
    test.setTimeout(180_000);
    const errors = trackErrors(page);
    await page.goto(appUrl("/image-to-ascii"));
    await uploadImage(page, FIXTURES.smallImage);

    const pre = page.locator("pre");
    await expect(pre, "one terminal viewport").toHaveCount(1);
    await expect
      .poll(async () => (await pre.textContent())?.length ?? 0, {
        timeout: 90_000,
      })
      .toBeGreaterThan(100);

    const normal = await pre.textContent();
    await wordsOf(page, ASCII_INVERT).click();
    await expect(checkboxOf(page, ASCII_INVERT)).toBeChecked();

    await expect
      .poll(async () => (await pre.textContent()) !== normal, {
        message: "invert changes the mapped characters",
        timeout: 90_000,
      })
      .toBe(true);

    const inverted = await pre.textContent();
    await wordsOf(page, ASCII_INVERT).click();
    await expect
      .poll(async () => (await pre.textContent()) === normal, {
        message: "and un-inverting restores the original rendering",
        timeout: 90_000,
      })
      .toBe(true);

    expect(inverted, "the render really happened, both times").not.toBe(normal);
    expect(realErrors(errors)).toEqual([]);
  });
});
