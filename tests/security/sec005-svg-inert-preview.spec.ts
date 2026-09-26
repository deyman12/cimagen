import { expect, test } from "@playwright/test";
import { appUrl, realErrors, trackErrors, FIXTURES } from "../helpers/app";
import { uploadImage } from "../helpers/upload";

// SEC-005 regression: the generated SVG must reach the page only through an
// inert <img src="data:image/svg+xml,..."> (SvgPreviewCard), never injected
// as live inline SVG. Lucide icons are inline SVGs by design, so the check
// targets user-content shapes (<svg><image>) rather than "no svg anywhere".

test.describe("SEC-005 svg-converter inert preview", () => {
  test("preview renders via data-URI <img>, no inline user SVG in DOM", async ({
    page,
  }) => {
    test.setTimeout(120_000);
    const errors = trackErrors(page);
    await page.goto(appUrl("/svg-converter"));
    await uploadImage(page, FIXTURES.smallImage);

    const previewImg = page.getByRole("img", {
      name: "Generated SVG preview",
    });
    await expect(previewImg, "SVG preview appears as an <img>").toBeVisible({
      timeout: 60_000,
    });

    const src = await previewImg.getAttribute("src");
    expect(src, "preview src is an svg data URI").toMatch(
      /^data:image\/svg\+xml/,
    );

    // No live inline copy of the generated SVG: an <image> element inside an
    // <svg> can only come from user content (lucide icons never nest <image>).
    await expect(page.locator("svg image")).toHaveCount(0);

    expect(realErrors(errors)).toEqual([]);
  });
});
