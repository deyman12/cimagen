import { expect, test, type Page } from "@playwright/test";
import {
  appUrl,
  autoDownloadModels,
  realErrors,
  trackErrors,
  FIXTURES,
} from "../helpers/app";
import { uploadImage } from "../helpers/upload";
import { expectDownload } from "../helpers/downloads";

// QR-1 (DEC-Q4-3): detected regions are automatic starting points the user can
// move/resize/correct, and the user can add entirely new blur areas. The hard
// product promise is that a hand-placed box is NEVER silently discarded by a
// detection re-run and that it reaches the export. Only the browser can prove
// both, because the guarantee lives in how the overlay writes normalized
// geometry back into state that syncFaceActivity cannot see.
//
// The overlay reads and writes the box's inline percentage, so the box's own
// style is the honest completion signal — the same primitive the QS-1 tile test
// uses.

const BOX = "[data-region-kind]";

async function readPct(
  page: Page,
  selector: string,
  prop: "left" | "top" | "width" | "height",
): Promise<number> {
  return page.locator(selector).first().evaluate((node, key) => {
    const style = (node as HTMLElement).style as unknown as Record<string, string>;
    const match = /(-?\d+(?:\.\d+)?)%/.exec(style[key] ?? "");
    return match ? Number(match[1]) : NaN;
  }, prop);
}

/** The centre of a region's hit area, to press and drag it. */
async function boxCentre(page: Page, selector: string) {
  const box = await page.locator(selector).first().boundingBox();
  expect(box, `${selector} has a box on screen`).not.toBeNull();
  return { x: box!.x + box!.width / 2, y: box!.y + box!.height / 2 };
}

/** The centre of a region's corner resize handle. */
async function handleCentre(page: Page, selector: string) {
  const box = await page
    .locator(selector)
    .first()
    .locator("[data-region-handle]")
    .boundingBox();
  expect(box, `${selector} renders a resize handle`).not.toBeNull();
  return { x: box!.x + box!.width / 2, y: box!.y + box!.height / 2 };
}

async function dragBy(page: Page, from: { x: number; y: number }, dx: number, dy: number) {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x + dx * 0.4, from.y + dy * 0.4, { steps: 4 });
  await page.mouse.move(from.x + dx, from.y + dy, { steps: 4 });
  await page.mouse.up();
}

test.describe("face blur manual regions (QR-1)", () => {
  test("adds a blur area on a faceless photo, moves and resizes it, and exports it", async ({
    page,
  }) => {
    test.setTimeout(180_000);
    // The gps fixture renders taller than the default 900px viewport, so a
    // box dragged toward the bottom puts its corner handle below the fold —
    // and Playwright's mouse (unlike a real user) never scrolls. Widen the
    // viewport so the whole canvas, and the handle, stay on screen.
    await page.setViewportSize({ width: 1280, height: 1400 });
    const errors = trackErrors(page);
    await page.goto(appUrl("/face-blur"));
    const consent = autoDownloadModels(page);
    await uploadImage(page, FIXTURES.gpsImage);

    // The detector ran and found nothing — PNG is disabled on a 0-region image.
    await expect(page.getByText(/No faces detected\. Try a clearer/)).toBeVisible({
      timeout: 120_000,
    });
    const exportPng = page.getByRole("button", { name: "PNG", exact: true });
    await expect(exportPng).toBeDisabled();

    // Add one. A single hand-drawn region is enough to make the tool exportable:
    // manual regions count toward the export gate, not just detections.
    await page.getByRole("button", { name: "Add blur area" }).click();
    const manual = `${BOX}[data-region-kind="manual"]`;
    await expect(page.locator(manual)).toHaveCount(1);
    await expect(page.getByText(/^1 manual$/)).toBeVisible();
    await expect(exportPng).toBeEnabled();

    // Moving the box writes a new normalized origin back into state.
    const beforeLeft = await readPct(page, manual, "left");
    const beforeTop = await readPct(page, manual, "top");
    await dragBy(page, await boxCentre(page, manual), 60, 40);
    expect(
      await readPct(page, manual, "left"),
      "a drag moves the box right",
    ).toBeGreaterThan(beforeLeft);
    expect(
      await readPct(page, manual, "top"),
      "a drag moves the box down",
    ).toBeGreaterThan(beforeTop);

    // Resizing by the corner grows the extent without moving the origin.
    const beforeWidth = await readPct(page, manual, "width");
    await dragBy(page, await handleCentre(page, manual), 40, 30);
    expect(
      await readPct(page, manual, "width"),
      "the corner handle widens the box",
    ).toBeGreaterThan(beforeWidth);

    // A detection re-run must not discard the manual region (DEC-Q4-3).
    await page.getByRole("button", { name: "Quality", exact: true }).click();
    await expect
      .poll(() => page.locator(manual).count(), { timeout: 120_000 })
      .toBe(1);
    await expect(page.getByText(/^1 manual$/)).toBeVisible();

    // And it reaches the export.
    await expectDownload(page, () => exportPng.click(), { extension: "png" });

    expect(await consent.drain()).toBeGreaterThan(0);
    expect(realErrors(errors)).toEqual([]);
  });

  test("dragging a manual region does not drag the before/after slider", async ({
    page,
  }) => {
    test.setTimeout(180_000);
    const errors = trackErrors(page);
    await page.goto(appUrl("/face-blur"));
    const consent = autoDownloadModels(page);
    await uploadImage(page, FIXTURES.gpsImage);
    await expect(page.getByText(/No faces detected/)).toBeVisible({ timeout: 120_000 });

    await page.getByRole("button", { name: "Add blur area" }).click();
    const manual = `${BOX}[data-region-kind="manual"]`;
    await expect(page.locator(manual)).toHaveCount(1);

    // The slider handle's inline left% is the reveal position; it starts at 50.
    const sliderHandle = page
      .locator("div.select-none[style*='touch-action'] div[style*='translateX']")
      .first();
    const positionOf = () =>
      sliderHandle.evaluate((node) =>
        Number.parseFloat((node as HTMLElement).style.left),
      );
    const positionBefore = await positionOf();
    expect(positionBefore, "the reveal slider starts centred").toBeCloseTo(50, 1);

    await dragBy(page, await boxCentre(page, manual), 80, 0);

    expect(
      await positionOf(),
      "the region drag is stopped before the slider",
    ).toBeCloseTo(positionBefore, 1);

    expect(await consent.drain()).toBeGreaterThan(0);
    expect(realErrors(errors)).toEqual([]);
  });

  test("a detected face graduates to a manual region when dragged and survives re-detection", async ({
    page,
  }) => {
    test.setTimeout(240_000);
    const errors = trackErrors(page);
    await page.goto(appUrl("/face-blur"));
    const consent = autoDownloadModels(page);
    await uploadImage(page, FIXTURES.facePhoto);

    const detected = `${BOX}[data-region-kind="detected"]`;
    const exportPng = page.getByRole("button", { name: "PNG", exact: true });
    await expect(exportPng, "detection finds the face").toBeEnabled({
      timeout: 120_000,
    });
    await expect(page.locator(detected).first()).toBeVisible();

    const detectedBefore = await page.locator(detected).count();
    expect(detectedBefore).toBeGreaterThanOrEqual(1);

    // Drag the automatic box: it becomes a user region (DEC-Q4-3 — a corrected
    // face is authored geometry, so it must survive the next reconciliation).
    await dragBy(page, await boxCentre(page, detected), 50, 30);

    const manual = `${BOX}[data-region-kind="manual"]`;
    await expect
      .poll(() => page.locator(manual).count(), { timeout: 30_000 })
      .toBe(1);
    expect(
      await page.locator(detected).count(),
      "the face the user took over left the automatic set",
    ).toBe(detectedBefore - 1);

    // A tier change re-runs the whole detector; the corrected box stays put.
    await page.getByRole("button", { name: "Quality", exact: true }).click();
    await expect
      .poll(() => page.locator(manual).count(), { timeout: 120_000 })
      .toBe(1);
    await expect(page.getByText(/^1 manual$/)).toBeVisible();

    await expectDownload(page, () => exportPng.click(), { extension: "png" });

    expect(await consent.drain()).toBeGreaterThan(0);
    expect(realErrors(errors)).toEqual([]);
  });
});
