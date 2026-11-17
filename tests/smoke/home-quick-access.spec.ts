import { expect, test } from "@playwright/test";
import { appUrl, realErrors, trackErrors } from "../helpers/app";

/**
 * The two homepage discovery shortcuts added in the owner redesign (2026-11-17):
 *
 *  - Ctrl+K focuses the search input from anywhere on the page (and does not
 *    hand the chord to the browser's own address-bar search);
 *  - opening a tool records it in the "Recently Used / Pinned" strip, which is
 *    backed by localStorage and survives a back-navigation and a reload. Pinning
 *    is a second, explicit bit: it survives the same reload and flips the chip's
 *    control from `Pin …` to `Unpin …`.
 *
 * The strip being real is the assertion, not the presence of a label: an empty
 * visit says so, a used tool becomes a link that goes back to that tool, and the
 * stored shape is the one `homeRecent.ts` writes.
 */

const RECENT_KEY = "home-recent-tools";

const strip = (page: import("@playwright/test").Page) =>
  page.getByRole("list", { name: "Recently used and pinned tools" });

async function openToolAndReturn(
  page: import("@playwright/test").Page,
  href: string,
): Promise<void> {
  await page.locator(`#catalogue a[href="/cimagen${href}"]`).click();
  await expect(page).toHaveURL(new RegExp(`${href.replace("/", "\\/")}`));
  await page.goBack();
  await expect(page.locator("#catalogue")).toBeVisible();
}

test.describe("home quick access", () => {
  test("Ctrl+K focuses the search box", async ({ page }) => {
    const errors = trackErrors(page);
    await page.goto(appUrl("/"), { waitUntil: "domcontentloaded" });

    const search = page.locator("#tool-search");
    await expect(search).not.toBeFocused();

    await page.keyboard.press("Control+k");
    await expect(search).toBeFocused();

    // The focused field is the real one: typing narrows the panel.
    await page.keyboard.type("ascii");
    await expect(
      page
        .locator("div.max-w-2xl")
        .filter({ has: search })
        .getByText(/matching tools?/),
    ).toBeVisible();

    // Esc still hands focus back, so Ctrl+K can be undone by the same keyboard.
    await page.keyboard.press("Escape");
    await expect(search).not.toBeFocused();
    expect(realErrors(errors)).toEqual([]);
  });

  test("opening a tool records it, and the chip survives a reload", async ({ page }) => {
    const errors = trackErrors(page);
    await page.goto(appUrl("/"), { waitUntil: "domcontentloaded" });

    await expect(
      page.getByText("Tools you open or pin appear here."),
      "a fresh visit has no history to show",
    ).toBeVisible();

    await openToolAndReturn(page, "/face-blur");

    const faceBlur = strip(page).getByRole("link", { name: "Face Blur" });
    await expect(faceBlur).toBeVisible();
    await expect(
      page.getByText("Tools you open or pin appear here."),
      "the empty hint gives way to real chips",
    ).toHaveCount(0);

    expect(
      await page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? "null"), RECENT_KEY),
      "the stored shape is the one the module writes",
    ).toEqual({ recent: ["face-blur"], pinned: [] });

    await page.reload({ waitUntil: "domcontentloaded" });
    await expect(faceBlur).toBeVisible();
    // And the chip is a real shortcut, not decoration.
    await expect(faceBlur).toHaveAttribute("href", /\/cimagen\/face-blur$/);

    expect(realErrors(errors)).toEqual([]);
  });

  test("a pinned tool survives the reload and can be unpinned", async ({ page }) => {
    const errors = trackErrors(page);
    await page.goto(appUrl("/"), { waitUntil: "domcontentloaded" });
    await openToolAndReturn(page, "/image-to-ascii");

    const pin = page.getByRole("button", { name: "Pin Image to ASCII" });
    await expect(pin).toBeVisible();
    await pin.click();
    await expect(pin, "the control reports the pinned state").toHaveAttribute(
      "aria-pressed",
      "true",
    );

    await page.reload({ waitUntil: "domcontentloaded" });
    const unpin = page.getByRole("button", { name: "Unpin Image to ASCII" });
    await expect(unpin, "the pin outlived the reload").toBeVisible();
    await expect(unpin).toHaveAttribute("aria-pressed", "true");
    await expect(strip(page).getByRole("link", { name: "Image to ASCII" })).toBeVisible();

    await unpin.click();
    await expect(
      page.getByRole("button", { name: "Pin Image to ASCII" }),
      "unpinning flips the control back",
    ).toBeVisible();
    expect(
      await page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? "null"), RECENT_KEY),
    ).toEqual({ recent: ["image-to-ascii"], pinned: [] });

    expect(realErrors(errors)).toEqual([]);
  });
});
