import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * PG-05: reset-to-defaults *ownership*, guarded as an inventory.
 *
 * The premise this file replaces was measured, not assumed. `reports/94` §2
 * found defaults already exist as data — a `DEFAULT_*_SETTINGS` object behind
 * every parameter panel — so what was missing was never the values. It was the
 * edge: nothing in the app could put them back. Driving the built app found the
 * cost (nudging ten sliders and re-uploading the same file both leave the panel
 * dirty, `reports/94` §3) and two hazards: a panel whose reset only reaches part
 * of its state, and a fourth meaning for the word `Reset`.
 *
 * So the arms guard the ways that decays:
 *
 * - Arm 1 — a feature that owns settings state and owns no way back is a red
 *   test, not a gap nobody noticed. The census is derived from the sources; the
 *   exemptions are named, and each one's reason is re-checked below.
 * - Arm 2 — the control's label has one owner. Three `Reset` buttons existed
 *   before PG-05 and each is scoped by its container (crop transforms, sample
 *   markup, watermark layers). A fourth hand-written label in a *settings* card
 *   is how `Export`/`Download` happened (IN-11).
 * - Arm 3 — no feature may bypass the primitive by calling `setSettings` with
 *   the defaults object itself. That is the same line, copied, and it silently
 *   skips the dirty bookkeeping that makes the button enable.
 * - Arm 4 — the primitive keeps both halves. A reset that forgets `isDirty`
 *   leaves a panel that says "dirty" while showing defaults; a dirty flag that
 *   reads something other than the defaults it restores is the same lie sideways.
 */

const ROOT = join(__dirname, "..", "..");

const srcFiles = (dir: string): string[] => {
  const out: string[] = [];
  const walk = (d: string): void => {
    for (const name of readdirSync(d)) {
      const p = join(d, name);
      if (statSync(p).isDirectory()) walk(p);
      else if (p.endsWith(".tsx") || p.endsWith(".ts")) out.push(p);
    }
  };
  walk(join(ROOT, dir));
  return out;
};

const relOf = (abs: string): string => relative(ROOT, abs).split(sep).join("/");

const read = (rel: string): string => readFileSync(join(ROOT, rel), "utf8");

const featureDirs = readdirSync(join(ROOT, "src", "features"));

const filesOf = (feature: string): string[] =>
  srcFiles(join("src", "features", feature)).map(relOf);

/** Every settings-bearing feature, as `feature:file` pairs for failure text. */
const anyFileOf = (
  feature: string,
  test: (text: string, rel: string) => boolean,
): boolean => filesOf(feature).some((rel) => test(read(rel), rel));

/* ------------------------------------------------------------------ arm 1 */

/**
 * Owns settings *state*, which is the obligation: a `DEFAULT_*_SETTINGS` object
 * in the slice, or a `useState<XxxSettings>`. Merely naming the type is not
 * enough to owe a reset, and naming the constant is enough even if the hook
 * never reads it — that is the gap this item was opened for.
 */
const ownsSettings = (feature: string): boolean =>
  anyFileOf(
    feature,
    (text) =>
      /\bDEFAULT_[A-Z0-9_]*SETTINGS\b/.test(text) ||
      /useState<\w*Settings>\(/.test(text),
  );

const hasResetPrimitive = (feature: string): boolean =>
  anyFileOf(feature, (text) => /useResettableSettings[<(]/.test(text));

/**
 * A button whose *visible label* is exactly `Reset` — the JSX text child on its
 * own line, or trailing an icon element. Both shapes exist in the tree, and the
 * shared control is a third that this file is not about.
 */
const rendersResetLabel = (text: string): boolean =>
  /^\s*Reset\s*$/m.test(text) || /\/>\s*Reset\s*$/m.test(text);

/**
 * Named exemptions, each with the measurement that earned it. An exemption whose
 * reason has gone false is a bug (arm 1b), so this list cannot quietly rot into
 * a way of hiding an unadopted feature.
 */
const EXEMPT: ReadonlyArray<{ feature: string; why: string }> = [
  {
    feature: "advanced-cropper",
    why: "its reset is a transform `Reset view` that restores 6 of the 15 keys and no longer claims the bare panel word `Reset`; PG-05 declined a second whole-panel reset here and PG-27 fixed the label rather than widening behaviour, so the control now says what it covers",
  },
  {
    feature: "html-to-image",
    why: "its defaults are one object, but the thirteen settings fields live in sixteen separate `useState` calls across two hooks, so there is no single setter to own",
  },
];

const exemptNames = EXEMPT.map((e) => e.feature).sort();

const unreset = featureDirs
  .filter((f) => ownsSettings(f) && !hasResetPrimitive(f) && !exemptNames.includes(f))
  .sort();

const adoptingFeatures = featureDirs
  .filter((f) => hasResetPrimitive(f))
  .sort();

describe("every settings-owning feature owns a way back", () => {
  it("no feature is missing a reset outside the named exemptions", () => {
    expect(unreset, "features with settings state and no reset").toEqual([]);
  });

  it("the adoption is the twenty parameter panels the item measured", () => {
    expect(adoptingFeatures).toEqual([
      "background-blur",
      "background-remover",
      "barcode-generator",
      "bluearchive-logo",
      "color-palette-extractor",
      "color-splash",
      "face-blur",
      "image-adjust",
      "image-compressor",
      "image-resizer",
      "image-to-ansi-art",
      "image-to-ascii",
      "image-to-emoji-mosaic",
      "image-to-line-art",
      "image-to-pixel",
      "image-upscaler",
      "lowres-generator",
      "passport-photo-maker",
      "pdf-converter",
      "photo-filters",
    ]);
  });

  /**
   * PG-26: the one adopting feature whose reset is *scoped*, not whole-panel.
   * `bluearchive-logo` holds its two authored fields and its three parameters in
   * one card, so the honest split is data — the resettable defaults carry the
   * parameters and nothing else. This arm replaces the old exemption's reason:
   * the text is no longer "reason enough to ship no way back", it is "reason to
   * keep the text OUT of the way back." If a future edit folds leftText/rightText
   * into `DEFAULT_BLUEARCHIVE_PARAM_SETTINGS` — i.e. makes Reset delete the user's
   * words — this goes red, and that is the point.
   */
  it("bluearchive-logo's reset covers the parameters and never the authored text", () => {
    const constants = read(
      "src/features/bluearchive-logo/lib/constants.ts",
    );
    const body = constants
      .slice(constants.indexOf("DEFAULT_BLUEARCHIVE_PARAM_SETTINGS"))
      .match(/=\s*\{([\s\S]*?)\n\};/)?.[1];
    expect(body, "the resettable defaults object is locatable").toBeTruthy();
    const keys = [...body!.matchAll(/^\s*([A-Za-z0-9_]+):/gm)].map((m) => m[1]);
    expect(keys.sort(), "exactly the three tunables, no authored text").toEqual([
      "decorationOffsetX",
      "decorationOffsetY",
      "transparentMode",
    ]);

    const card = read(
      "src/features/bluearchive-logo/components/BlueArchiveLogoSettingsCard.tsx",
    );
    expect(card, "the card still edits each text field by hand").toContain(
      'onUpdateSetting("leftText"',
    );
    expect(card).toContain('onUpdateSetting("rightText"');
    expect(card, "and the scoped reset is the shared control").toContain(
      "<ResetSettingsButton",
    );
  });

  /**
   * An exemption is a claim about the code, so it is checkable. These three arms
   * fail when the reason stops describing the file, which is when the feature
   * should be adopted or the reason rewritten — not when someone edits the list.
   */
  it("each exemption still describes what it says", () => {
    /**
     * The cropper's exemption is not "it has another Reset somewhere" — it is
     * that the other Reset is rendered *inside the same settings card*, by
     * `CropToolbar` at `CropSettingsCard.tsx:108`. That is the collision.
     */
    expect(
      read("src/features/advanced-cropper/components/CropSettingsCard.tsx"),
      "the transform toolbar is still inside the settings card",
    ).toContain("<CropToolbar");
    const cropToolbar = read(
      "src/features/advanced-cropper/components/CropToolbar.tsx",
    );
    expect(
      rendersResetLabel(cropToolbar),
      "PG-27: the toolbar no longer claims the bare panel word `Reset`",
    ).toBe(false);
    expect(
      cropToolbar,
      "and now names the scope it actually resets",
    ).toContain("Reset view");
    expect(hasResetPrimitive("advanced-cropper")).toBe(false);

    /**
     * The other half of that exemption, and the half that was *wrong* in the
     * first draft of `reports/94` §4: the existing control is not a reset of the
     * panel, it is a reset of six named keys. Both numbers are checkable, so
     * neither is left as prose.
     */
    const crop = read("src/features/advanced-cropper/hooks/useAdvancedCropper.ts");
    const restored = crop
      .slice(crop.indexOf("resetTransforms"))
      .match(/setSettings\(\(current\)\s*=>\s*\(\{[\s\S]*?\}\),?\s*\)/)?.[0];
    expect(
      [...(restored?.matchAll(/^\s{6}([A-Za-z0-9_]+):/gm) ?? [])].map((m) => m[1]),
      "which keys the cropper's own Reset actually restores",
    ).toEqual(["zoom", "rotation", "offsetX", "offsetY", "flipX", "flipY"]);
    const cropDefaults = read(
      "src/features/advanced-cropper/lib/cropConstants.ts",
    );
    expect(
      [
        ...cropDefaults
          .slice(cropDefaults.indexOf("DEFAULT_CROP_SETTINGS"))
          .matchAll(/^\s{2}([A-Za-z0-9_]+):/gm),
      ].map((m) => m[1]).length,
      "and how many keys that settings object actually holds",
    ).toBe(15);

    const stateCalls = [
      "src/features/html-to-image/hooks/useHtmlToImage.ts",
      "src/features/html-to-image/hooks/useHtmlViewport.ts",
    ].reduce(
      (n, rel) => n + (read(rel).match(/useState[<(]/g) ?? []).length,
      0,
    );
    /**
     * Thirteen of these hold settings fields and three hold the markup itself.
     * A reset would have to reach all thirteen; the primitive takes one object.
     */
    expect(
      stateCalls,
      "html-to-image still keeps one useState per field",
    ).toBeGreaterThanOrEqual(16);
    expect(hasResetPrimitive("html-to-image")).toBe(false);
  });

  /**
   * The census is only meaningful if it can still see the surfaces it was written
   * against: both the obligation detector and the adoption detector fire on a
   * real feature, so neither can be a regex that matches nothing.
   */
  it("the census still sees both sides", () => {
    expect(ownsSettings("image-to-pixel")).toBe(true);
    expect(ownsSettings("metadata-viewer")).toBe(false);
    expect(hasResetPrimitive("image-to-pixel")).toBe(true);
    expect(hasResetPrimitive("metadata-viewer")).toBe(false);
    expect(EXEMPT.every((e) => ownsSettings(e.feature))).toBe(true);
  });
});

/* ------------------------------------------------------------------ arm 2 */

describe("the reset label has one owner", () => {
  /**
   * The bare word `Reset` as a whole-panel claim now has exactly two owners, each
   * scoped by the container it sits in: the sample-markup reset and the watermark
   * layer reset. `advanced-cropper` came off this list at PG-27 — its control was
   * a six-of-fifteen transform reset wearing the panel word, so it was renamed to
   * the scope it actually covers rather than widened. A third hand-written whole
   * `Reset` in a *settings* card is the `Export`/`Download` drift (IN-11) this
   * arm exists to refuse.
   */
  const PRE_EXISTING = [
    "src/features/html-to-image/components/HtmlSourceControls.tsx",
    "src/features/watermark-tool/components/WatermarkEditorHeader.tsx",
  ].sort();

  const bareLabels = srcFiles(join("src", "features"))
    .map(relOf)
    .filter((rel) => rendersResetLabel(read(rel)))
    .sort();

  it("the bare word Reset is only said by the three scoped controls", () => {
    expect(bareLabels, "feature files that render `Reset` as their own label").toEqual(
      PRE_EXISTING,
    );
  });

  /** The control is only the owner if the adopting cards actually render it. */
  it("every adopting feature renders the shared control", () => {
    const missing = adoptingFeatures.filter(
      (feature) => !anyFileOf(feature, (text) => text.includes("<ResetSettingsButton")),
    );
    expect(missing, "adopting features whose card never renders the button").toEqual(
      [],
    );
  });

  /**
   * And the card must be *told* whether to enable it. A button rendered but never
   * fed the dirty flag is the inert-though-present failure the announce item
   * already names: the control exists and does nothing useful. Both keys must
   * arrive from the same object — line-art's `onResetSettings` is the quick-modes
   * wrapper rather than the bare `resetSettings`, which is legitimate, so this
   * arm names the keys and leaves the identifiers to the browser layer.
   */
  it("every adopting view model feeds the dirty flag", () => {
    const missing = adoptingFeatures.filter(
      (feature) =>
        !anyFileOf(
          feature,
          (text) => text.includes("canResetSettings:") && text.includes("onResetSettings:"),
        ),
    );
    expect(missing, "adopting features with no dirty flag reaching the card").toEqual(
      [],
    );
  });
});

/* ------------------------------------------------------------------ arm 3 */

describe("the reset path has one implementation", () => {
  const bypasses = srcFiles(join("src", "features"))
    .map(relOf)
    .filter((rel) => /setSettings\(\s*DEFAULT_/.test(read(rel)))
    .sort();

  it("no feature hands the defaults object straight to its setter", () => {
    expect(bypasses, "features that bypass useResettableSettings.resetSettings").toEqual(
      [],
    );
  });

  /**
   * `image-to-ascii` is the one adopting feature that still writes its own
   * `setSettings(...)` — its charset-preset apply touches three keys at once, so
   * it is a *multi-key* update, not a reset. Pinning that keeps this from being
   * read as a licence to bypass the owner.
   */
  it("the surviving setSettings call is a multi-key update, not a reset", () => {
    const text = read("src/features/image-to-ascii/hooks/useAsciiSettings.ts");
    expect(text).toMatch(/setSettings\(\s*\(current\)\s*=>/);
    expect(text).not.toMatch(/setSettings\(\s*DEFAULT_/);
  });
});

/* ------------------------------------------------------------------ arm 4 */

describe("the primitive keeps both of its halves", () => {
  const OWNER = "src/shared/hooks/useResettableSettings.ts";
  const text = read(OWNER);

  it("reset restores the same object the dirty flag compares against", () => {
    expect(text).toContain("setSettings(defaults)");
    expect(text).toContain("settings[key] !== defaults[key]");
  });

  /**
   * `T extends object`, not `Record<string, unknown>`: several settings types are
   * interfaces, and an interface has no implicit index signature, so the wider
   * constraint silently infers `T` down to the constraint. Losing it means every
   * caller's keys stop being checked.
   */
  it("the constraint accepts interface-shaped settings", () => {
    expect(text).toMatch(/T extends object/);
    expect(text).not.toMatch(/T extends Record<string, unknown>/);
  });

  /**
   * Dirty is a shallow compare, so a *nested* value would be compared by
   * identity: a control that mutated one in place would leave the panel reading
   * clean while showing something that is not the default. No adopting feature
   * nests today. This arm says so, and goes red if one starts — which is the
   * point, because the fix at that moment is the compare, not the test.
   */
  it("no adopting settings object nests a value", () => {
    const nested = adoptingFeatures
      .flatMap((feature) =>
        filesOf(feature)
          .map((rel) => ({ rel, text: read(rel) }))
          .filter(({ text }) => /DEFAULT_[A-Z0-9_]*SETTINGS/.test(text))
          .flatMap(({ rel, text }) =>
            [...text.matchAll(/const (DEFAULT_[A-Z0-9_]*SETTINGS)[^=]*=\s*\{([\s\S]*?)\n\};/g)].map(
              (m) => ({
                rel,
                name: m[1] as string,
                body: m[2] as string,
              }),
            ),
          ),
      )
      .filter(({ body }) => /^\s*[\w]+:\s*[[{]/m.test(body))
      .map(({ name }) => name);
    expect(nested, "DEFAULT objects whose values are objects or arrays").toEqual([]);
  });

  /** The extractor has to actually find the objects, or the arm above is vacuous. */
  it("the nesting extractor sees all twenty defaults", () => {
    const found = adoptingFeatures.filter((feature) =>
      filesOf(feature).some((rel) =>
        /const DEFAULT_[A-Z0-9_]*SETTINGS[^=]*=\s*\{/.test(read(rel)),
      ),
    );
    expect(found.length, "adopting features with a locatable DEFAULT object").toBe(
      adoptingFeatures.length,
    );
  });
});
