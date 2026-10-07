import { expect } from "@playwright/test";
import type { Page } from "@playwright/test";

import { realErrors } from "./app";

/**
 * The browser's own "this format cannot be encoded" verdict, induced.
 *
 * `exportCanvasToBlob` rejects when `canvas.toBlob` hands back a null blob, and
 * a fresh canvas never yields null in Chromium — so the only way to drive the
 * encode-failure path at the surface is to wrap the prototype and have it report
 * null *on demand*. Two specs need it: `export-failure-banner.spec.ts` (the
 * failure reaches the tool's `role="alert"` banner) and
 * `announce-coverage.spec.ts` (the live region is not left promising a file that
 * will never arrive). They share this so the gate and its arming cannot drift.
 *
 * Arm only once the preview has settled: the app's own render pipelines call
 * `toBlob` too, and a gate that is already open fails the render instead of the
 * export.
 */
export async function installNullBlobGate(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.toBlob;
    HTMLCanvasElement.prototype.toBlob = function (
      this: HTMLCanvasElement,
      callback: BlobCallback,
      ...rest: unknown[]
    ) {
      const armed = (
        window as unknown as { __forceNullBlob?: boolean }
      ).__forceNullBlob;
      if (armed) {
        callback(null);
        return;
      }
      return original.call(
        this,
        callback,
        ...(rest as [string?, number?]),
      );
    } as typeof HTMLCanvasElement.prototype.toBlob;
  });
}

export function setNullBlobGate(page: Page, armed: boolean): Promise<unknown> {
  return page.evaluate((state: boolean) => {
    (
      window as unknown as { __forceNullBlob?: boolean }
    ).__forceNullBlob = state;
  }, armed);
}

/**
 * The failure log is deliberate (`console.error(exportError)` in the catch), so
 * the healthy-page assertion is not "no errors" but "exactly the one this arm
 * caused, and never an unhandled rejection" — before C3 the same click produced
 * no banner and an `Uncaught (in promise)` instead.
 */
export function expectOnlyTheExpectedLog(
  errors: string[],
  expected: string,
): void {
  const errs = realErrors(errors);
  expect(
    errs.filter((entry) => entry.startsWith("pageerror")),
    `unhandled page errors: ${errs.join(" | ")}`,
  ).toEqual([]);
  expect(errs.length, errs.join(" | ")).toBe(1);
  expect(errs[0]).toContain(expected);
}
