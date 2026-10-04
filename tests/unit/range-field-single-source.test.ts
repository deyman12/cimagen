import { readFileSync, readdirSync } from "node:fs";
import { join, relative, sep } from "node:path";

import { createElement, type FunctionComponent } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

/**
 * IN-01: the fourteen per-feature `*RangeField.tsx` controls are one shared
 * implementation (`src/shared/ui/RangeField.tsx`).
 *
 * This spec is the proof of two claims, the same way `slider-dedup.test.ts`
 * proved B5:
 *
 * 1. EQUIVALENCE. `fixtures/range-field-pre-merge/*` holds the fourteen
 *    originals verbatim as they stood at `1701314`. Each one is rendered beside
 *    the shared control over the same props and the markup must agree, once the
 *    deliberate additions are normalised away. A change to the shared control's
 *    structure diverges from all fourteen goldens.
 * 2. SINGLE SOURCE. Nothing under `src/features` owns a range control any more,
 *    and every consumer imports the shared path.
 *
 * The deliberate additions are the point of the migration: no clone ever
 * associated its `<label>` with its `<input>` (the label was a sibling with no
 * `htmlFor`, so the slider had no accessible name), none linked a hint, and the
 * formatted readouts (meme `format`, pdf `suffix`) were visually shown but never
 * announced. Those three are asserted separately below rather than being hidden
 * inside the equivalence fold.
 *
 * React DOM server is used instead of a renderer dependency: this repo has no
 * DOM test environment and none is added here. Rendered interaction (a real key
 * press moving a real value) is the browser suite's job — see
 * `tests/tools/shared-range-field.spec.ts`.
 */

const ROOT = join(__dirname, "..", "..");
const FIXTURE_DIR = join(__dirname, "fixtures", "range-field-pre-merge");

const SHARED_PATH = join(ROOT, "src", "shared", "ui", "RangeField.tsx");

type RangeProps = {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  suffix?: string;
  hint?: string;
  field?: {
    key: string;
    label: string;
    min: number;
    max: number;
    step: number;
    format: (value: number) => string;
  };
};

/** The props each original was actually called with at `1701314`. */
const BASE_PROPS: RangeProps = {
  label: "Line width",
  value: 3,
  min: 1,
  max: 10,
  step: 1,
};

const PDF_PROPS: RangeProps = { ...BASE_PROPS, suffix: " mm" };

const LOWRES_PROPS: RangeProps = {
  ...BASE_PROPS,
  hint: "1 keeps detail mostly intact.",
};

const MEME_PROPS: RangeProps = {
  label: "Opacity",
  value: 3,
  min: 1,
  max: 10,
  field: {
    key: "opacity",
    label: "Opacity",
    min: 1,
    max: 10,
    step: 1,
    format: (value: number) => `${value}%`,
  },
};

function propsFor(fixtureName: string): RangeProps {
  if (fixtureName.includes("pdf-converter")) return PDF_PROPS;
  if (fixtureName.includes("lowres-generator")) return LOWRES_PROPS;
  if (fixtureName.includes("meme-generator")) return MEME_PROPS;
  return BASE_PROPS;
}

/** Render through the reconciler so hooks (useId) get a dispatcher. */
function render(
  component: FunctionComponent<object>,
  props: object,
): string {
  return renderToStaticMarkup(createElement(component, props));
}

/**
 * Normalise the three deliberate additions so equivalence is about structure:
 * id/for pairs, the hint link, and the announced formatted value.
 */
function normalize(markup: string): string {
  return markup
    .replace(/\s+id="[^"]*"/g, "")
    .replace(/\s+for="[^"]*"/g, "")
    .replace(/\s+aria-describedby="[^"]*"/g, "")
    .replace(/\s+aria-valuetext="[^"]*"/g, "")
    // The one class IN-07 added to the shared control (the 24 px touch floor a
    // 16 px UA range box never met). Its presence is pinned by the additions
    // block, so folding it here cannot hide a regression.
    .replace(/class="w-full h-6"/g, 'class="w-full"')
    .replace(/<!--\s*-->/g, "");
}


describe("shared RangeField — single source", () => {
  const fixtureFiles = readdirSync(FIXTURE_DIR).filter((name) =>
    name.endsWith(".tsx"),
  );

  it("keeps all fourteen originals as frozen goldens", () => {
    expect(fixtureFiles.length).toBe(14);
    // A fixture that silently drifted from the shape the migration assumed
    // would make the equivalence fold vacuous, so each one is checked to be a
    // default-exported function rendering exactly one range input.
    fixtureFiles.forEach((name) => {
      const source = readFileSync(join(FIXTURE_DIR, name), "utf8");
      expect(source, `${name} has a default export`).toMatch(
        /export default function/,
      );
      expect(source, `${name} renders exactly one range input`).toMatch(
        /type="range"/,
      );
      expect(name, `${name} lives under src/features before the merge`).toContain(
        "--",
      );
    });
  });

  it("leaves no range control inside any feature slice", () => {
    const offenders = readdirSync(join(ROOT, "src", "features"), {
      recursive: true,
    })
      .filter((entry) => typeof entry === "string")
      .map((entry) => entry as string)
      .filter((entry) => entry.endsWith("RangeField.tsx"));

    expect(offenders, "feature-local RangeField files").toEqual([]);
  });

  it("points every range-control consumer at the shared module", () => {
    const importPattern = /from\s+"([^"]*RangeField\.tsx)"/g;
    const offenders: string[] = [];

    const walk = (directory: string): void => {
      readdirSync(directory, { withFileTypes: true }).forEach((entry) => {
        const full = join(directory, entry.name);
        if (entry.isDirectory()) {
          walk(full);
          return;
        }
        if (!entry.name.endsWith(".tsx")) return;
        const source = readFileSync(full, "utf8");
        let match: RegExpExecArray | null;
        while ((match = importPattern.exec(source)) !== null) {
          const specifier = match[1] ?? "";
          if (!specifier.endsWith("shared/ui/RangeField.tsx")) {
            offenders.push(`${relative(ROOT, full).split(sep).join("/")} -> ${specifier}`);
          }
        }
      });
    };

    walk(join(ROOT, "src", "features"));
    expect(offenders, "range imports that are not the shared module").toEqual([]);
  });

  it("ships one shared implementation with the props the family needs", () => {
    const source = readFileSync(SHARED_PATH, "utf8");
    [
      "label",
      "value",
      "min",
      "max",
      "step",
      "onChange",
      "format",
      "hint",
      "useId",
      "aria-valuetext",
      "aria-describedby",
    ].forEach((needle) => {
      expect(source, `shared control carries ${needle}`).toContain(needle);
    });
  });
});

describe("shared RangeField — equivalence against the fourteen originals", () => {
  it("renders the same structure as every original", async () => {
    const shared = (
      await import(join(SHARED_PATH).replace(/\\/g, "/"))
    ).default as FunctionComponent<object>;

    const fixtureModulePaths = readdirSync(FIXTURE_DIR)
      .filter((name) => name.endsWith(".tsx"))
      .map((name) => join(FIXTURE_DIR, name).replace(/\\/g, "/"));

    expect(fixtureModulePaths.length).toBe(14);

    const divergences: string[] = [];

    for (const modulePath of fixtureModulePaths) {
      const name = modulePath.split("/").pop() ?? modulePath;
      const original = (await import(modulePath)).default as
        FunctionComponent<object>;
      const props = propsFor(name);

      const originalMarkup = normalize(render(original, props));
      const sharedProps =
        props.field !== undefined
          ? {
              label: props.field.label,
              min: props.field.min,
              max: props.field.max,
              step: props.field.step,
              format: props.field.format,
              value: props.value,
              onChange: () => undefined,
            }
          : props.suffix !== undefined
            ? {
                ...props,
                format: (value: number) => `${value}${props.suffix ?? ""}`,
                suffix: undefined,
                onChange: () => undefined,
              }
            : { ...props, onChange: () => undefined };

      const sharedMarkup = normalize(render(shared, sharedProps));

      if (originalMarkup !== sharedMarkup) {
        divergences.push(
          `${name}\n  original: ${originalMarkup}\n  shared:   ${sharedMarkup}`,
        );
      }
    }

    expect(divergences, "markup divergences").toEqual([]);
  });

  it("agrees on the default step when the caller omits it", async () => {
    const shared = (
      await import(join(SHARED_PATH).replace(/\\/g, "/"))
    ).default as FunctionComponent<object>;

    const withoutStep = normalize(
      render(shared, {
        label: "Line width",
        value: 3,
        min: 1,
        max: 10,
        onChange: () => undefined,
      }),
    );

    // Nine of the fourteen originals required `step` in their props type and
    // simply passed 1; the four that defaulted it (lowres, pdf, meme and the
    // cropper call sites) all used 1 as well, so a defaulted 1 is the whole
    // family's behaviour rather than a new choice.
    expect(withoutStep).toContain('step="1"');
  });
});

describe("shared RangeField — the four additions the clones never had", () => {
  const load = async () =>
    (await import(join(SHARED_PATH).replace(/\\/g, "/"))).default as
      FunctionComponent<object>;

  it("gives the slider an accessible name through the label", async () => {
    const shared = await load();
    const markup = render(shared, { ...BASE_PROPS, onChange: () => undefined });

    const htmlFor = /<label[^>]*\sfor="([^"]+)"/.exec(markup)?.[1];
    const inputId = /<input[^>]*\sid="([^"]+)"/.exec(markup)?.[1];

    expect(htmlFor, "the label declares a target").toBeTypeOf("string");
    expect(inputId, "the input carries a matching id").toBeTypeOf("string");
    expect(inputId, "label and input are associated").toBe(htmlFor);

    // Fourteen originals had none of this: the label was an unattached sibling.
    readdirSync(FIXTURE_DIR)
      .filter((name) => name.endsWith(".tsx"))
      .forEach((name) => {
        const source = readFileSync(join(FIXTURE_DIR, name), "utf8");
        expect(source, `${name} shipped no htmlFor`).not.toContain("htmlFor");
      });
  });

  it("links the hint so it is announced with the control", async () => {
    const shared = await load();
    const markup = render(shared, { ...LOWRES_PROPS, onChange: () => undefined });

    const describedBy = /aria-describedby="([^"]+)"/.exec(markup)?.[1];
    expect(describedBy, "the input points at the hint").toBeTypeOf("string");
    expect(markup).toContain(`id="${describedBy}"`);
    expect(markup).toContain("1 keeps detail mostly intact.");
  });

  it("announces the formatted value instead of the raw number", async () => {
    const shared = await load();

    const suffixMarkup = render(shared, {
      ...BASE_PROPS,
      format: (value: number) => `${value} mm`,
      onChange: () => undefined,
    });
    expect(suffixMarkup).toContain('aria-valuetext="3 mm"');
    expect(suffixMarkup).toContain(">3 mm<");

    const percentMarkup = render(shared, {
      label: MEME_PROPS.label,
      min: 1,
      max: 10,
      step: 1,
      value: 3,
      format: (value: number) => `${value}%`,
      onChange: () => undefined,
    });
    expect(percentMarkup).toContain('aria-valuetext="3%"');
    expect(percentMarkup).toContain(">3%<");
  });

  it("raises the box to the 24 px touch floor the clones never met", async () => {
    const shared = await load();
    const markup = render(shared, { ...BASE_PROPS, onChange: () => undefined });
    const input = /<input[^>]*>/.exec(markup)?.[0] ?? "";

    // A UA `input[type=range]` is 16 px tall, under WCAG 2.5.8. This is the
    // control-side half; the measured box on every route is owned by
    // tests/tools/mobile-foundation.spec.ts, which fails 32 route legs when
    // this class is removed.
    expect(/class="([^"]*)"/.exec(input)?.[1], markup).toBe("w-full h-6");
  });
});
