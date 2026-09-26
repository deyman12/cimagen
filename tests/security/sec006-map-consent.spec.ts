import { expect, test } from "@playwright/test";
import { appUrl, realErrors, trackErrors, FIXTURES } from "../helpers/app";
import { uploadImage } from "../helpers/upload";

// SEC-006 regression: OSM tiles leak both the photo's GPS position and the
// visitor's IP, so the map only mounts behind explicit consent. The test
// counts tile-network requests before/after clicking "Show map" — the
// stable-domain pattern is asserted, not individual tile URLs (z/x/y vary).

const TILE_PATTERN = /tile\.openstreetmap\.org|openstreetmap\.org\/[^"]*\{z\}/i;

test.describe("SEC-006 map consent gate", () => {
  test("no tile requests until Show map is clicked", async ({ page }) => {
    test.setTimeout(120_000);
    const errors = trackErrors(page);
    const tileRequests: string[] = [];
    page.on("request", (req) => {
      if (TILE_PATTERN.test(req.url())) tileRequests.push(req.url());
    });

    await page.goto(appUrl("/metadata-viewer"));
    await uploadImage(page, FIXTURES.gpsImage);

    // GPS parsed from the fixture's injected EXIF. Longitude is encoded as
    // DMS rationals, so 12.0083 deg round-trips to 12.008333 exactly.
    await expect(
      page.getByText("GPS Location"),
      "GPS card renders from fixture EXIF",
    ).toBeVisible({ timeout: 30_000 });
    await expect(page.getByText("40.500000, 12.008333")).toBeVisible();

    // Consent gate: coordinates shown as text, zero tile traffic so far.
    const showMap = page.getByRole("button", { name: "Show map" });
    await expect(showMap).toBeVisible();
    expect(tileRequests, "no tiles requested before consent").toHaveLength(0);

    await showMap.click();
    await expect
      .poll(() => tileRequests.length, {
        message: "tiles load only after explicit consent",
        timeout: 30_000,
      })
      .toBeGreaterThan(0);

    expect(realErrors(errors)).toEqual([]);
  });
});
