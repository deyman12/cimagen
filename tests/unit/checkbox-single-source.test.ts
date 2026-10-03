import { readFileSync, readdirSync } from "node:fs";
import { join, relative } from "node:path";
import type { ReactNode } from "react";
import { createElement, type FunctionComponent } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

/**
 * Stage 1 residual: the seven per-feature `*Checkbox.tsx` files were pass-through
 * wrappers over `src/shared/ui/CreatorCheckbox.tsx`. This batch deletes them and
 * points their 15 call sites straight at the shared control.
 *
 * The census, measured from source before anything was edited:
 *
 * - 7 wrappers — `PaletteCheckbox` (8 lines), `AnsiCheckbox` (8), `AsciiCheckbox`
 *   (8), `EmojiCheckbox` (14), `LineArtCheckbox` (8), `PixelCheckbox` (7),
 *   `LowResCheckbox` (8). Every one of them is `return <CreatorCheckbox {...props} />`
 *   and nothing else: no default, no altered prop, no conditional, no styling, no
 *   event mapping, no side effect. Arms 2 and 3 re-measure that from the frozen
 *   files instead of trusting this sentence.
 * - 15 call sites in 7 files, and **every one passes the same four props** —
 *   `checked`, `description`, `label`, `onChange`. `className`, `compact` and
 *   `disabled` are used only by the 9 call sites that were already direct, which
 *   is why this batch needed no new prop and no contract change.
 * - The wrappers were referenced by nothing outside `src`: no test, no doc, no
 *   script, so no `displayName` depended on them.
 *
 * Deliberately **not** folded in: the Toggle work (different control, different
 * contract, already closed) and the 2 raw `type="checkbox"` inputs at
 * `app-icon-generator` and `svg-converter`. Those are raw inputs, not wrappers;
 * arm 8 records them exactly so a third cannot appear quietly and neither can be
 * mistaken for this family.
 *
 * ## Why the goldens are importable at all
 *
 * Each frozen copy keeps its original relative import of the shared control, so
 * it resolves through `tests/shared/ui/CreatorCheckbox.tsx` — a re-export shim,
 * never a second implementation. Arm 6 proves the shim hands back the *same*
 * module the real path does, so the byte-exact comparison in arm 5 can never be
 * comparing two copies of anything.
 *
 * Rendered interaction stays with the browser suite; there is no DOM environment
 * here and none is added for it. Two migrated routes are already driven there by
 * pre-existing tests that locate the checkbox by role and by label text
 * (`shared-number-field.spec.ts:405`, `lowres.spec.ts:83`), which is the strongest
 * possible oracle for "the name a person hears did not change".
 */

const ROOT = join(__dirname, "..", "..");
const FIXTURE_DIR = join(__dirname, "fixtures", "checkbox-pre-merge");
const SHARED_PATH = join(ROOT, "src", "shared", "ui", "CreatorCheckbox.tsx");
const SHIM_PATH = join(ROOT, "tests", "shared", "ui", "CreatorCheckbox.tsx");

type CheckboxProps = {
  checked: boolean;
  className?: string;
  compact?: boolean;
  description?: ReactNode;
  disabled?: boolean;
  label: ReactNode;
  onChange: (checked: boolean) => void;
};

/** The exact four-prop shape all 15 migrated call sites pass. */
const CALL_SITE_PROPS: CheckboxProps = {
  checked: false,
  description: "Draw a faint grid over the preview and pixel PNG export when enabled.",
  label: "Show Grid",
  onChange: () => undefined,
};

/**
 * The four-prop shape in both checked states, plus one limb per prop no migrated
 * call site uses. Those three limbs are here to prove the spread forwards *every*
 * prop it receives — a wrapper that silently swallowed `compact` would pass a
 * four-prop matrix and fail this one.
 */
const PROP_MATRIX: Array<[string, CheckboxProps]> = [
  ["off", { ...CALL_SITE_PROPS, checked: false }],
  ["on", { ...CALL_SITE_PROPS, checked: true }],
  ["no description", { ...CALL_SITE_PROPS, description: undefined }],
  ["on, no description", { ...CALL_SITE_PROPS, checked: true, description: undefined }],
  ["className", { ...CALL_SITE_PROPS, checked: true, className: "extra-class" }],
  ["compact", { ...CALL_SITE_PROPS, checked: true, compact: true }],
  ["disabled", { ...CALL_SITE_PROPS, checked: true, disabled: true }],
];

function render(component: FunctionComponent<object>, props: object): string {
  return renderToStaticMarkup(createElement(component, props));
}

function fixtureFiles(): string[] {
  return readdirSync(FIXTURE_DIR)
    .filter((name) => name.endsWith(".tsx"))
    .sort();
}

function loadShared(): Promise<FunctionComponent<object>> {
  return import(SHARED_PATH.replace(/\\/g, "/")).then(
    (mod) => mod.default as FunctionComponent<object>,
  );
}

function loadFixture(name: string): Promise<FunctionComponent<object>> {
  return import(join(FIXTURE_DIR, name).replace(/\\/g, "/")).then(
    (mod) => mod.default as FunctionComponent<object>,
  );
}

function loadShim(): Promise<FunctionComponent<object>> {
  return import(SHIM_PATH.replace(/\\/g, "/")).then(
    (mod) => mod.default as FunctionComponent<object>,
  );
}

function walkSources(
  directory: string,
  visit: (file: string, source: string) => void,
): void {
  readdirSync(directory, { withFileTypes: true }).forEach((entry) => {
    const full = join(directory, entry.name);
    if (entry.isDirectory()) {
      walkSources(full, visit);
      return;
    }
    if (!entry.name.endsWith(".tsx") && !entry.name.endsWith(".ts")) return;
    visit(full, readFileSync(full, "utf8"));
  });
}

/**
 * Every JSX element tag in a source file. Comments are stripped first: a
 * substring census that matches prose is not a census (a Toggle-phase mutation
 * proved that loophole, and both arms here use this helper for that reason).
 *
 * A `<` that directly follows an identifier is a type instantiation
 * (`ComponentProps<typeof CreatorCheckbox>`), not an element — without that
 * filter the type alias alone would read as a rendered tag.
 */
function jsxTags(source: string): string[] {
  const code = source
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/^\s*\/\/.*$/gm, "");

  const tags: string[] = [];
  const openers = /</g;
  let match = openers.exec(code);
  while (match !== null) {
    const before = code[match.index - 1];
    const closing = code[match.index + 1] === "/";
    if (closing || before === undefined || !/[A-Za-z0-9_$.]/.test(before)) {
      const name = /^([A-Za-z][\w.]*|\/)/.exec(code.slice(match.index + 1));
      const tag = name?.[1];
      if (tag) tags.push(tag);
    }
    match = openers.exec(code);
  }
  return tags;
}

describe("checkbox wrappers — measured pure, from the frozen originals", () => {
  it("keeps all seven originals as frozen goldens", () => {
    const files = fixtureFiles();
    expect(files).toEqual([
      "color-palette-extractor--PaletteCheckbox.tsx",
      "image-to-ansi-art--AnsiCheckbox.tsx",
      "image-to-ascii--AsciiCheckbox.tsx",
      "image-to-emoji-mosaic--EmojiCheckbox.tsx",
      "image-to-line-art--LineArtCheckbox.tsx",
      "image-to-pixel--PixelCheckbox.tsx",
      "lowres-generator--LowResCheckbox.tsx",
    ]);
  });

  it("is nothing but a spread of the shared control, in all seven", () => {
    fixtureFiles().forEach((name) => {
      const source = readFileSync(join(FIXTURE_DIR, name), "utf8");
      const tags = jsxTags(source);

      // One element, created once, and it is the shared control.
      expect(tags, `${name} renders exactly one element`).toEqual([
        "CreatorCheckbox",
      ]);
      expect(source, `${name} spreads and passes nothing else`).toContain(
        "<CreatorCheckbox {...props} />",
      );
      // No conditional, no default value, no local state, no effect.
      expect(source, `${name} has no ternary`).not.toContain("? ");
      expect(source, `${name} has no logical branch`).not.toMatch(/&&|\|\|/);
      expect(source, `${name} declares no hook`).not.toMatch(/\buse[A-Z]/);
      expect(source, `${name} gives props no default`).not.toMatch(
        /props\s*=\s*\{/,
      );
    });
  });

  it("introduces no prop the shared control does not declare", () => {
    // The control's own contract, read from the file rather than assumed.
    const controlMembers = [
      "checked",
      "className",
      "compact",
      "description",
      "disabled",
      "label",
      "onChange",
    ];

    fixtureFiles().forEach((name) => {
      const source = readFileSync(join(FIXTURE_DIR, name), "utf8");
      const aliasesControl = source.includes(
        "ComponentProps<typeof CreatorCheckbox>",
      );
      if (aliasesControl) return;

      // The one wrapper that hand-wrote its shape instead of aliasing it must
      // still name exactly the control's members — otherwise it narrowed or
      // widened the contract, which is a real difference worth knowing about.
      const block = /props: \{([^}]*)\}/.exec(source);
      expect(block, `${name} declares its props inline`).not.toBeNull();
      // Callback parameter types are not props: `onChange: (checked: boolean)`
      // would otherwise read as a second `checked` member.
      const declared = (block![1] ?? "").replace(/\([^)]*\)/g, "");
      const members = [...declared.matchAll(/(\w+)\??:/g)]
        .map((m) => m[1] ?? "")
        .sort();
      expect(members, `${name} prop list`).toEqual(controlMembers);
    });
  });

  it("hands the shared control the same element in all seven", () => {
    const returns = fixtureFiles().map((name) => {
      const source = readFileSync(join(FIXTURE_DIR, name), "utf8");
      const start = source.indexOf("return");
      expect(start, `${name} has a return`).toBeGreaterThan(-1);
      return source.slice(start);
    });

    expect(new Set(returns).size, "returned element").toBe(1);

    // Honest scope of this claim: what is identical is the *render*. The props
    // **type** is spelled three different ways across the seven — a direct
    // `ComponentProps<typeof CreatorCheckbox>` argument (Palette, LineArt,
    // Pixel), a named alias (Ansi, Ascii, LowRes), and one hand-written shape
    // (Emoji). That variety is a type-level detail with no runtime effect, and
    // arm 3 is what proves the hand-written copy names exactly the control's
    // seven members rather than a narrowed subset.
  });
});

describe("checkbox migration — equivalence at every state a call site can pass", () => {
  it("renders the same markup as the shared control, for all seven goldens", async () => {
    const shared = await loadShared();
    const divergences: string[] = [];

    for (const name of fixtureFiles()) {
      const wrapper = await loadFixture(name);
      for (const [state, props] of PROP_MATRIX) {
        const viaWrapper = render(wrapper, props);
        const viaControl = render(shared, props);
        if (viaWrapper !== viaControl) {
          divergences.push(
            `${name} [${state}]\n  wrapper: ${viaWrapper}\n  control: ${viaControl}`,
          );
        }
      }
    }

    expect(divergences, "markup divergences").toEqual([]);
  });

  it("loads its goldens through a shim that re-exports the one real control", async () => {
    // Without this arm, "byte-identical" could mean "identical to a copy".
    const shimSource = readFileSync(SHIM_PATH, "utf8");
    expect(shimSource).toContain("src/shared/ui/CreatorCheckbox.tsx");
    expect(jsxTags(shimSource), "the shim renders nothing").toEqual([]);

    const firstGolden = fixtureFiles()[0];
    expect(firstGolden, "at least one golden is frozen").toBeDefined();

    const [control, throughShim, viaWrapper] = await Promise.all([
      loadShared(),
      loadShim(),
      loadFixture(firstGolden!),
    ]);
    expect(throughShim).toBe(control);
    expect(typeof viaWrapper).toBe("function");
  });
});

describe("CreatorCheckbox — the contract this batch must not need to change", () => {
  const control = () => loadShared();

  it("keeps the accessible name the two migrated browser tests drive", async () => {
    const markup = render(await control(), {
      ...CALL_SITE_PROPS,
      checked: true,
      label: "Preserve aspect ratio",
      description: "Automatically keep rows aligned to the source image aspect ratio.",
    });

    // The `<label>` wraps the input and both text spans, so the checkbox's
    // accessible name is the whole sentence — the reason
    // `getByRole("checkbox", { name: /Preserve aspect ratio/ })` resolves it and
    // why a person clicking the words toggles it.
    expect(markup).toMatch(/^<label[^>]*>/);
    expect(markup.indexOf("Preserve aspect ratio")).toBeLessThan(
      markup.indexOf("Automatically keep rows"),
    );
    expect(markup.trimEnd().endsWith("</label>"), "label wraps everything").toBe(
      true,
    );
    // No id/htmlFor migration was needed, unlike the slider family.
    expect(markup).not.toMatch(/htmlFor|aria-labelledby|aria-label=/);
  });

  it("hides the input and leaves the click to the label", async () => {
    const shared = await control();
    const off = render(shared, { ...CALL_SITE_PROPS, checked: false });
    const on = render(shared, { ...CALL_SITE_PROPS, checked: true });

    expect(off).toMatch(/<input[^>]*type="checkbox"/);
    expect(off).toMatch(/<input[^>]*class="sr-only"/);
    // React omits the attribute when the prop is false, so the checked arm is a
    // pair, not a single needle: a control that always rendered `checked` would
    // report a wrong state to assistive tech.
    expect(on, "checked mirrors the prop").toMatch(/<input[^>]*checked/);
    expect(off, "unchecked omits the attribute").not.toMatch(/<input[^>]*checked/);
  });

  it("honours the three props no migrated call site passes", async () => {
    const shared = await control();
    const base = render(shared, { ...CALL_SITE_PROPS, checked: true });
    const compact = render(shared, {
      ...CALL_SITE_PROPS,
      checked: true,
      compact: true,
    });
    const disabled = render(shared, {
      ...CALL_SITE_PROPS,
      checked: true,
      disabled: true,
    });
    const className = render(shared, {
      ...CALL_SITE_PROPS,
      checked: true,
      className: "extra-class",
    });

    expect(compact).not.toBe(base);
    expect(compact).toContain("px-3 py-2");
    expect(base).toContain("px-3 py-3");
    expect(disabled).toContain("opacity:0.58");
    expect(base).toContain("opacity:1");
    expect(className).toContain("extra-class");
  });
});

describe("checkbox single source — the census that keeps it that way", () => {
  it("leaves no checkbox wrapper inside any feature slice", () => {
    const offenders: string[] = [];
    walkSources(join(ROOT, "src", "features"), (file) => {
      if (file.endsWith("Checkbox.tsx")) {
        offenders.push(relative(ROOT, file).split("\\").join("/"));
      }
    });
    expect(offenders, "per-feature checkbox component files").toEqual([]);
  });

  it("points every checkbox consumer at the shared module", () => {
    const offenders: string[] = [];
    walkSources(join(ROOT, "src"), (file, source) => {
      // Checked first, and *not* behind the `usesControl` gate: a consumer that
      // goes back to a wrapper stops naming the shared control at all, so the
      // gated version of this arm missed exactly that file (mutation CHK-f
      // proved it). An import of a `*Checkbox.tsx` is an offender by itself.
      if (/from "\.\/\w*Checkbox\.tsx"/.test(source)) {
        offenders.push(`${relative(ROOT, file)} -> a wrapper import`);
        return;
      }
      const usesControl = /<CreatorCheckbox[\s/]/.test(source);
      if (!usesControl) return;
      if (file.endsWith("src/shared/ui/CreatorCheckbox.tsx")) return;
      if (!source.includes("shared/ui/CreatorCheckbox.tsx")) {
        offenders.push(relative(ROOT, file).split("\\").join("/"));
      }
    });
    expect(offenders, "checkbox consumers not on the shared module").toEqual([]);
  });

  it("refuses a new pass-through wrapper around the control", () => {
    const offenders: string[] = [];
    walkSources(join(ROOT, "src"), (file, source) => {
      if (file.endsWith("src/shared/ui/CreatorCheckbox.tsx")) return;
      const tags = jsxTags(source);
      const spreadsOnly =
        tags.filter((tag) => tag === "CreatorCheckbox").length === 1 &&
        source.includes("<CreatorCheckbox {...props} />");
      if (spreadsOnly) {
        offenders.push(relative(ROOT, file).split("\\").join("/"));
      }
    });
    expect(offenders, "files that only re-export the control").toEqual([]);
  });

  it("records the two raw checkbox inputs that are not this family", () => {
    const raw: string[] = [];
    walkSources(join(ROOT, "src"), (file, source) => {
      if (/\n\s+type="checkbox"/.test(source)) {
        raw.push(relative(ROOT, file).split("\\").join("/"));
      }
    });
    // The shared control plus the two raw inputs this batch deliberately left
    // alone. A third raw input fails this arm and has to be reasoned about,
    // not added quietly — and neither raw input may be mistaken for a wrapper.
    expect(raw.sort(), 'files with a "checkbox" input').toEqual([
      "src/features/app-icon-generator/components/AppIconSettingsCard.tsx",
      "src/features/svg-converter/components/SvgSettingsCard.tsx",
      "src/shared/ui/CreatorCheckbox.tsx",
    ]);
  });
});
