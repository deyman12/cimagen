import { expect, test } from "@playwright/test";
import { appUrl, realErrors, trackErrors } from "../helpers/app";
import { uploadImage } from "../helpers/upload";
import { FIXTURES } from "../helpers/app";

// B5 (Phase 34): six features shared one before/after reveal-slider hook by
// copy-paste; they now share one implementation. `tests/unit/slider-dedup.test.ts`
// replays the six pre-merge copies against it and proves the arithmetic, the
// guards and the capture calls agree — but only the browser proves the wiring
// that the shim cannot see: the ref really lands on the container, the spread
// handlers really fire on real pointer events, and `setPointerCapture` really
// keeps a drag alive after the cursor leaves the element.
//
// Two consumers are driven here because they were the two different shapes being
// merged: lowres-generator had its own exported module, image-to-pixel had a
// module-local function inside its preview hook. The other four features are the
// same wiring (asserted by the census) and their pages are mounted by the rest
// of this suite.

const CONTAINER = "div.select-none[style*='touch-action']";
// The handle is `absolute inset-y-0` with no width of its own, so it has an
// empty box and is not "visible" in Playwright's sense; its inline `left` is
// the readable state.
const HANDLE = "div.pointer-events-none[style*='translateX']";

/** The reveal position, read off the handle the hook drives. */
async function positionOf(page: import("@playwright/test").Page): Promise<number> {
  const handle = page.locator(CONTAINER).locator(HANDLE).first();
  const style = await handle.getAttribute("style");
  const match = /left:\s*([\d.]+)%/.exec(style ?? "");
  expect(match, `handle carries a left percentage, got: ${style}`).not.toBeNull();
  return Number(match?.[1]);
}

async function openPreview(
  page: import("@playwright/test").Page,
  route: string,
): Promise<{ x: number; y: number; width: number; height: number }> {
  await page.goto(appUrl(route));
  await uploadImage(page, FIXTURES.smallImage);

  const container = page.locator(CONTAINER);
  await expect(container, `${route} renders one slider container`).toHaveCount(1);
  await expect(
    container.locator(HANDLE).first(),
    `${route} renders the handle inside it`,
  ).toHaveCount(1);

  const box = await waitForSettledSlider(page);
  expect(
    box.width,
    "and a non-zero width to divide by",
  ).toBeGreaterThan(40);
  return box;
}

/**
 * The preview canvases start at the browser's default 300x150 and step to the
 * rendered sizes when the first debounced render commits (measured on
 * image-to-pixel in Phase 39: 300x150 -> 64x64 -> 144x144), while a busy
 * overlay covers the slider for the middle of that sequence. A box measured
 * in one step and pressed in the next misses the container — the full suite
 * under load hit that window (1.6s 300x150 measure, commit mid-arm). Wait
 * until the overlay is clear and the container's box repeats across a
 * sample interval, then measure once.
 */
async function waitForSettledSlider(
  page: import("@playwright/test").Page,
): Promise<{ x: number; y: number; width: number; height: number }> {
  const container = page.locator(CONTAINER);
  const busyOverlay = page.locator(
    "main div.absolute.inset-0:has(.animate-spin)",
  );
  let previous = await container.boundingBox();
  expect(previous, "the slider container has a box").not.toBeNull();

  for (let attempt = 0; attempt < 80; attempt += 1) {
    await page.waitForTimeout(250);
    const current = await container.boundingBox();
    if (
      current !== null &&
      previous !== null &&
      Math.abs(current.x - previous.x) < 0.5 &&
      Math.abs(current.y - previous.y) < 0.5 &&
      Math.abs(current.width - previous.width) < 0.5 &&
      Math.abs(current.height - previous.height) < 0.5 &&
      (await busyOverlay.count()) === 0
    ) {
      return current;
    }
    if (current !== null) previous = current;
  }

  throw new Error("the slider never reached a settled, uncovered state");
}

test.describe("before/after reveal slider", () => {
  test("dragging inside the preview moves it, and a captured drag clamps outside", async ({
    page,
  }) => {
    test.setTimeout(120_000);
    const errors = trackErrors(page);
    const box = await openPreview(page, "/lowres-generator");
    const midY = box.y + box.height / 2;

    expect(await positionOf(page), "initial position").toBe(50);

    // Pressing itself repositions: the pointer is not required to move first.
    await page.mouse.move(box.x + box.width * 0.25, midY);
    await page.mouse.down();
    expect(await positionOf(page), "press at a quarter").toBeCloseTo(25, 1);

    await page.mouse.move(box.x + box.width * 0.75, midY);
    expect(await positionOf(page), "drag to three quarters").toBeCloseTo(75, 1);

    // Past either edge the pointer is outside the element, but capture keeps the
    // drag on the container — the position clamps instead of running away.
    await page.mouse.move(box.x - 60, midY);
    expect(await positionOf(page), "drag past the left edge clamps at 0").toBe(0);

    await page.mouse.move(box.x + box.width + 60, midY);
    expect(await positionOf(page), "drag past the right edge clamps at 100").toBe(100);

    await page.mouse.up();

    // The release ended the drag: moving now must not move the reveal.
    await page.mouse.move(box.x + box.width * 0.5, midY);
    expect(await positionOf(page), "release ends the drag").toBe(100);

    expect(realErrors(errors), "no page errors while dragging").toEqual([]);
  });

  test("hovering without pressing does not move it", async ({ page }) => {
    test.setTimeout(120_000);
    const errors = trackErrors(page);
    const box = await openPreview(page, "/image-to-pixel");
    const midY = box.y + box.height / 2;

    const before = await positionOf(page);

    await page.mouse.move(box.x + box.width * 0.9, midY);
    await page.mouse.move(box.x + box.width * 0.1, midY);
    expect(await positionOf(page), "pointer moves without a press").toBe(before);

    await page.mouse.move(box.x + box.width * 0.8, midY);
    await page.mouse.down();
    expect(await positionOf(page), "a press at 80% repositions").toBeCloseTo(80, 1);
    await page.mouse.up();

    expect(realErrors(errors), "no page errors while hovering and pressing").toEqual([]);
  });
});
