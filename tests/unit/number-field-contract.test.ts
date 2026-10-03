import { readFileSync, readdirSync } from "node:fs";
import { join, relative, sep } from "node:path";

import { createElement, type FunctionComponent } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

/**
 * IN-01 item 2: the numeric field contract (`src/shared/ui/NumberField.tsx`).
 * The census behind it is `contexts/09` §11 — twelve inputs in six files, every
 * one of them rendered as an unattached label sibling (no accessible name), none
 * enforcing the `min`/`max` it advertised, and seven relying on
 * `Number(value) || fallback` to keep `Number("")` = 0 out of state.
 *
 * Unlike `range-field-single-source.test.ts`, this family does NOT fold to byte
 * equality: the clones carried four different class/token variants and the
 * canonical control adopts the majority one (10 of 12). So the goldens are
 * compared on what must not have changed — the visible label text, the input's
 * type and its value/min/max attributes — while the two deliberate deltas
 * (label association, style unification) are asserted separately as the
 * additions they are. Typing behaviour (draft, empty field, clamp on blur) needs
 * a real event loop and lives in `tests/tools/shared-number-field.spec.ts`.
 */

const ROOT = join(__dirname, "..", "..");
const FIXTURE_DIR = join(__dirname, "fixtures", "number-field-pre-merge");
const SHARED_PATH = join(ROOT, "src", "shared", "ui", "NumberField.tsx");

type Props = Record<string, unknown>;

function markup(
  component: FunctionComponent<Props>,
  props: Props,
): string {
  return renderToStaticMarkup(createElement(component, props));
}

const CONTROLS = ["label", "value", "min", "max", "onChange"] as const;

describe("NumberField — pure fold", () => {
  const load = async () => await import(SHARED_PATH.replace(/\\/g, "/"));

  it("accepts only a parseable draft", async () => {
    const { parseDraft } = await load();

    expect(parseDraft("")).toBeNull();
    expect(parseDraft("   ")).toBeNull();
    expect(parseDraft("abc")).toBeNull();
    expect(parseDraft("1,000")).toBeNull();
    expect(parseDraft("8")).toBe(8);
    expect(parseDraft("-120")).toBe(-120);
    expect(parseDraft("0.1")).toBe(0.1);
    // The point of the guard: an emptied field must not become 0.
    expect(parseDraft("")).not.toBe(0);
  });

  it("clamps only inside the bounds the caller declared", async () => {
    const { clampToRange } = await load();

    expect(clampToRange(3, 8, 240)).toBe(8);
    expect(clampToRange(500, 8, 240)).toBe(240);
    expect(clampToRange(30, 8, 240)).toBe(30);
    expect(clampToRange(-400, -120, 120)).toBe(-120);
    // svg-converter declares no bounds at all; inventing some here would be a
    // product decision the census did not earn.
    expect(clampToRange(9999)).toBe(9999);
    expect(clampToRange(9999, 1)).toBe(9999);
    expect(clampToRange(-5, undefined, 100)).toBe(-5);
    expect(clampToRange(105, undefined, 100)).toBe(100);
  });
});

describe("NumberField — single source", () => {
  it("keeps the retired clone as a frozen golden that never linked its label", () => {
    const goldens = readdirSync(FIXTURE_DIR).filter((name) =>
      name.endsWith(".tsx"),
    );
    expect(goldens).toHaveLength(1);

    const source = readFileSync(
      join(FIXTURE_DIR, "bluearchive-logo--BlueArchiveLogoNumberField.tsx"),
      "utf8",
    );
    expect(source).toMatch(/export default function/);
    expect(source).toMatch(/type="number"/);
    // The defect, pinned on the original bytes: the golden emits no `id=`
    // anywhere, so its label could never target the input.
    expect(source).not.toContain("htmlFor");
    expect(source).not.toContain("id=");
  });

  it("leaves no numeric field inside any feature slice", () => {
    const offenders = readdirSync(join(ROOT, "src", "features"), {
      recursive: true,
    })
      .filter((entry): entry is string => typeof entry === "string")
      .filter((entry) => entry.endsWith("NumberField.tsx"));

    expect(offenders).toEqual([]);
  });

  it("points every numeric-field consumer at the shared module", () => {
    const importPattern = /from\s+"([^"]*NumberField\.tsx)"/g;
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
          if (!specifier.endsWith("shared/ui/NumberField.tsx")) {
            offenders.push(
              `${relative(ROOT, full).split(sep).join("/")} -> ${specifier}`,
            );
          }
        }
      });
    };

    walk(join(ROOT, "src", "features"));
    expect(offenders).toEqual([]);
  });

  it("ships the props and semantics the census asked for", () => {
    const source = readFileSync(SHARED_PATH, "utf8");
    [
      ...CONTROLS,
      "step",
      "disabled",
      "hint",
      "useId",
      "htmlFor",
      "aria-describedby",
      "parseDraft",
      "clampToRange",
      "onBlur",
    ].forEach((needle) => {
      expect(source, `shared control carries ${needle}`).toContain(needle);
    });
  });
});

describe("NumberField — what must not have changed", () => {
  const props = {
    label: "X Offset",
    value: -12,
    min: -120,
    max: 120,
    onChange: () => undefined,
  };

  it("keeps the visible label text and the input's own attributes", async () => {
    const shared = (await import(SHARED_PATH.replace(/\\/g, "/"))).default as FunctionComponent<Props>;
    const golden = (
      await import(
        join(FIXTURE_DIR, "bluearchive-logo--BlueArchiveLogoNumberField.tsx").replace(
          /\\/g,
          "/",
        )
      )
    ).default as FunctionComponent<Props>;

    const sharedMarkup = markup(shared, props);
    const goldenMarkup = markup(golden, { ...props, step: 1 });

    // HTML's default step is 1, so the canonical control omitting the attribute
    // is the same behaviour, not a change — asserted rather than assumed.
    expect(goldenMarkup).toContain('step="1"');
    expect(sharedMarkup).not.toContain("step=");

    for (const needle of [
      '>X Offset</label>',
      'type="number"',
      'value="-12"',
      'min="-120"',
      'max="120"',
    ]) {
      expect(goldenMarkup, `golden keeps ${needle}`).toContain(needle);
      expect(sharedMarkup, `shared keeps ${needle}`).toContain(needle);
    }
  });

  it("associates the label with the input, which no clone ever did", async () => {
    const shared = (await import(SHARED_PATH.replace(/\\/g, "/"))).default as FunctionComponent<Props>;
    const rendered = markup(shared, props);

    const htmlFor = /<label[^>]*\sfor="([^"]+)"/.exec(rendered)?.[1];
    const inputId = /<input[^>]*\sid="([^"]+)"/.exec(rendered)?.[1];

    expect(htmlFor, "the label declares a target").toBeTypeOf("string");
    expect(inputId, "the input carries a matching id").toBeTypeOf("string");
    expect(inputId).toBe(htmlFor);
  });

  it("links the hint and passes step and disabled through", async () => {
    const shared = (await import(SHARED_PATH.replace(/\\/g, "/"))).default as FunctionComponent<Props>;

    const withHint = markup(shared, { ...props, hint: "Offsets are in pixels." });
    const describedBy = /aria-describedby="([^"]+)"/.exec(withHint)?.[1];
    expect(describedBy, "the input points at the hint").toBeTypeOf("string");
    expect(withHint).toContain(`id="${describedBy}"`);
    expect(withHint).toContain("Offsets are in pixels.");

    const disabled = markup(shared, { ...props, step: 0.1, disabled: true });
    expect(disabled).toContain('step="0.1"');
    expect(disabled).toContain("disabled");
  });
});
