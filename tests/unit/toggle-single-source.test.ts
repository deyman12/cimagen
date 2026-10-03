import { readFileSync, readdirSync } from "node:fs";
import { join, relative, sep } from "node:path";

import { createElement, type FunctionComponent } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

/**
 * IN-01: the two per-feature switch controls are one shared implementation
 * (`src/shared/ui/Toggle.tsx`).
 *
 * The census that set the contract, all of it measured before any code was
 * written:
 *
 * - 2 clones. `HtmlToggle.tsx` (71 lines) and `UpscalerToggle.tsx` (69). Their
 *   JSX bodies are **byte-identical** — arm "the two goldens differ only in the
 *   type they name" re-measures that from the frozen files rather than trusting
 *   the claim. These are also the tree's only `role="switch"`/`aria-checked`
 *   implementations, so the contract is the whole family, not one member of it.
 * - 5 call sites, and every one passes the same five props: `checked`,
 *   `disabled`, `label`, `description`, `onChange`. There is no consumer-only
 *   prop to design around, and the shared control therefore has none.
 * - The only real difference was that one file exported a named props type
 *   nothing outside the file imported. That is a shape difference, not a
 *   behaviour difference, so the canonical control exports its own.
 *
 * Because the family already had what the slider family lacked — a `<button>`
 * takes its accessible name from its own text, so `role="switch"` was already
 * reachable by name — this migration adds nothing. Equivalence is therefore
 * asserted **byte-exact**, with no normalisation, over every state the call
 * sites can produce. Any structural change to the shared control diverges from
 * both goldens.
 *
 * Rendered interaction is the browser suite's job — see
 * `tests/tools/shared-toggle.spec.ts`. There is no DOM test environment here
 * and none is added for it.
 */

const ROOT = join(__dirname, "..", "..");
const FIXTURE_DIR = join(__dirname, "fixtures", "toggle-pre-merge");

const SHARED_PATH = join(ROOT, "src", "shared", "ui", "Toggle.tsx");

type ToggleProps = {
  checked: boolean;
  disabled?: boolean;
  description?: string;
  label: string;
  onChange: (checked: boolean) => void;
};

/** The exact shape `HtmlDeviceFrameControls.tsx` passes to the device-frame limb. */
const FULL_PROPS: ToggleProps = {
  checked: false,
  disabled: false,
  description: "Wrap the capture inside a browser-style presentation frame.",
  label: "Device Frame",
  onChange: () => undefined,
};

/**
 * Every state a call site can produce. The two `disabled` limbs are live in the
 * product — `disabled={fullPage}` at html-to-image, `disabled={!hasImage}` at
 * the upscaler — and `disabled` is also passed as `undefined` by three call
 * sites, which React renders differently from `false` (the attribute is
 * omitted), so all three are covered.
 */
const PROP_MATRIX: Array<[string, ToggleProps]> = [
  ["off, enabled", { ...FULL_PROPS, checked: false, disabled: false }],
  ["on, enabled", { ...FULL_PROPS, checked: true, disabled: false }],
  ["off, disabled", { ...FULL_PROPS, checked: false, disabled: true }],
  ["on, disabled", { ...FULL_PROPS, checked: true, disabled: true }],
  ["off, disabled omitted", { ...FULL_PROPS, checked: false, disabled: undefined }],
  ["on, disabled omitted", { ...FULL_PROPS, checked: true, disabled: undefined }],
  ["no description", { ...FULL_PROPS, description: undefined }],
  ["on, no description", { ...FULL_PROPS, checked: true, description: undefined }],
];

function render(
  component: FunctionComponent<object>,
  props: object,
): string {
  return renderToStaticMarkup(createElement(component, props));
}

/** The JSX body of a clone: everything after the closing `) {` of the component. */
function bodyOf(source: string): string {
  const start = source.indexOf("  return (");
  expect(start, "fixture has a single return block").toBeGreaterThan(-1);
  return source.slice(start);
}

function fixtureFiles(): string[] {
  return readdirSync(FIXTURE_DIR).filter((name) => name.endsWith(".tsx"));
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

describe("shared Toggle — single source", () => {
  it("keeps both originals as frozen goldens", () => {
    const files = fixtureFiles();
    expect(files.length).toBe(2);
    files.forEach((name) => {
      const source = readFileSync(join(FIXTURE_DIR, name), "utf8");
      expect(source, `${name} has a default export`).toMatch(
        /export default function/,
      );
      expect(source, `${name} is a switch`).toContain('role="switch"');
      expect(source, `${name} reports its own state`).toContain("aria-checked");
      expect(
        source.match(/<button/g) ?? [],
        `${name} renders exactly one button`,
      ).toHaveLength(1);
      expect(name, `${name} names the feature it came from`).toContain("--");
    });
  });

  it("the two goldens differ only in the type they name", () => {
    const [html, upscaler] = fixtureFiles().sort();
    const htmlSource = readFileSync(join(FIXTURE_DIR, html!), "utf8");
    const upscalerSource = readFileSync(join(FIXTURE_DIR, upscaler!), "utf8");

    // The census claim, re-measured: identical render bodies, so a shared
    // control is a collapse and not a redesign.
    expect(bodyOf(upscalerSource)).toBe(bodyOf(htmlSource));

    // …and the one difference that is real, recorded so nobody re-litigates it
    // as a behavioural fork: a named props type nothing outside the file used.
    expect(htmlSource).toContain("export type HtmlToggleProps");
    expect(upscalerSource).not.toContain("export type");

    const sources = readdirSync(join(ROOT, "src"), { recursive: true })
      .filter((entry) => typeof entry === "string")
      .map((entry) => entry as string)
      .filter((entry) => entry.endsWith(".ts") || entry.endsWith(".tsx"));
    const namedTypeConsumers = sources
      .filter(
        (entry) =>
          !entry.endsWith(join("components", "HtmlToggle.tsx")) &&
          !entry.endsWith("HtmlToggle.tsx"),
      )
      .filter((entry) =>
        readFileSync(join(ROOT, "src", entry), "utf8").includes(
          "HtmlToggleProps",
        ),
      );
    expect(
      namedTypeConsumers,
      "the exported props type was never imported",
    ).toEqual([]);
  });

  it("leaves no switch control inside any feature slice", () => {
    const offenders = readdirSync(join(ROOT, "src", "features"), {
      recursive: true,
    })
      .filter((entry) => typeof entry === "string")
      .map((entry) => entry as string)
      .filter((entry) => entry.endsWith("Toggle.tsx"));

    expect(offenders, "feature-local Toggle files").toEqual([]);
  });

  it("keeps the shared module as the only role=switch implementation", () => {
    const owners: string[] = [];
    // A switch *implementation*, not a mention: the attribute is matched in its
    // JSX position. TGL-a proved why — dropping the attribute from the control
    // left the shared file's own doc comment as a grep hit, so a plain substring
    // census counts prose as a control.
    walkSources(join(ROOT, "src"), (file, source) => {
      if (/\n\s+role="switch"/.test(source)) owners.push(relative(ROOT, file));
    });

    expect(
      owners.map((entry) => entry.split(sep).join("/")),
      "files that implement a switch",
    ).toEqual(["src/shared/ui/Toggle.tsx"]);
  });

  it("points every switch consumer at the shared module", () => {
    const importPattern = /from\s+"([^"]*Toggle\.tsx)"/g;
    const offenders: string[] = [];

    walkSources(join(ROOT, "src", "features"), (file, source) => {
      let match: RegExpExecArray | null;
      while ((match = importPattern.exec(source)) !== null) {
        const specifier = match[1] ?? "";
        if (!specifier.endsWith("shared/ui/Toggle.tsx")) {
          offenders.push(
            `${relative(ROOT, file).split(sep).join("/")} -> ${specifier}`,
        );
        }
      }
    });

    expect(offenders, "toggle imports that are not the shared module").toEqual(
      [],
    );
  });

  it("ships one shared implementation with the props the family needs", () => {
    const source = readFileSync(SHARED_PATH, "utf8");
    [
      'role="switch"',
      "aria-checked",
      "aria-disabled",
      "disabled",
      "label",
      "description",
      "if (!disabled)",
      "onChange(!checked)",
      "translateX(22px)",
      "translateX(2px)",
    ].forEach((needle) => {
      expect(source, `shared control carries ${needle}`).toContain(needle);
    });
    // Two of these needles are source pins for claims the browser layer cannot
    // make. `if (!disabled)`: TGL-d deleted it and all 14 browser tests stayed
    // green — measured to the mechanism (`dispatchClick` in
    // `shared-toggle.spec.ts`), React fires no mouse event on a disabled form
    // element, so no click path at all can reach the guard. A source needle is
    // therefore the *only* evidence that it is there. `translateX(22px)`: the
    // knob's travel is asserted as a computed `matrix(...)`, which a source
    // needle cannot see.
  });

  it("declares exactly the five props the five call sites pass", () => {
    const source = readFileSync(SHARED_PATH, "utf8");
    const block = /export type ToggleProps = \{([^}]*)\}/.exec(source);
    expect(block, "the control declares its props as a type").not.toBeNull();

    const keys = (block![1] ?? "")
      .split("\n")
      .map((line) => /^\s*([a-zA-Z]+)\??:\s/.exec(line)?.[1])
      .filter((key): key is string => typeof key === "string")
      .sort();

    // Nothing that exists for one consumer, and nothing the family passes that
    // the control drops.
    expect(keys).toEqual(["checked", "description", "disabled", "label", "onChange"]);
  });

  it("refuses a third switch clone at either shape", () => {
    const featureSwitches = readdirSync(join(ROOT, "src", "features"), {
      recursive: true,
    })
      .filter((entry) => typeof entry === "string")
      .map((entry) => entry as string)
      .filter((entry) => entry.endsWith(".tsx"))
      .filter((entry) =>
        readFileSync(join(ROOT, "src", "features", entry), "utf8").includes(
          'role="switch"',
        ),
      );
    expect(featureSwitches, "a feature that grew its own switch").toEqual([]);
  });
});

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

describe("shared Toggle — byte-exact equivalence against both originals", () => {
  it("renders the same markup as every golden in every state the call sites produce", async () => {
    const shared = await loadShared();
    const names = fixtureFiles();
    expect(names.length).toBe(2);

    const divergences: string[] = [];

    for (const name of names) {
      const original = await loadFixture(name);
      for (const [state, props] of PROP_MATRIX) {
        const originalMarkup = render(original, props);
        const sharedMarkup = render(shared, props);
        if (originalMarkup !== sharedMarkup) {
          divergences.push(
            `${name} [${state}]\n  original: ${originalMarkup}\n  shared:   ${sharedMarkup}`,
          );
        }
      }
    }

    // No normalisation: this family already had the accessible name, so the
    // migration adds nothing and has nothing to excuse.
    expect(divergences, "markup divergences").toEqual([]);
  });

  it("derives its accessible name from its own text, as both goldens did", async () => {
    const shared = await loadShared();
    const markup = render(shared, FULL_PROPS);

    // A <button role="switch"> takes its name from its content: the label span
    // and the description span are inside the button, and nothing outside the
    // button is required to name it. That is why this collapse needs no htmlFor
    // — unlike the slider family (reports/53), whose labels were siblings.
    expect(markup).toMatch(/^<button[^>]*role="switch"[^>]*>/);
    expect(markup.indexOf(FULL_PROPS.label)).toBeLessThan(
      markup.indexOf(FULL_PROPS.description!),
    );
    expect(markup.endsWith("</button>")).toBe(true);
    expect(markup).not.toContain("htmlFor");
    expect(markup).not.toContain('aria-labelledby');
    expect(markup).not.toContain('aria-label=');
  });
});
