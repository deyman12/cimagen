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

describe("NumberField — inline batches", () => {
  // The remaining numeric inputs are inline JSX inside settings cards, not
  // component files, so a batch cannot be frozen as an `R100` rename. The
  // deleted markup is instead sliced out verbatim with `git show HEAD:<path>`
  // and pinned here, and the equivalence permit is that every attribute that
  // slice declared still reaches the input after the migration — label text,
  // min, max, step — while the defects it carries do not survive.

  type Batch = {
    /** `<route> — <file>` label used in assertion messages. */
    name: string;
    slice: string;
    card: string;
    fields: Declared[];
    /**
     * The fold the deleted markup compiled each typed value with, counted per
     * site. Every earlier batch used a magic-number guard (`Number(v) || 1200`);
     * the svg-converter pair used no guard at all, so for it the pinned string is
     * the call the site made and the magic-number reading does not apply.
     */
    fallbacks: Array<[string, number]>;
    /** Label -> the state it must edit, as it appears in the card source. */
    wiring: Array<[label: string, handler: string]>;
    /** Conditions the card renders each field behind; absent means always shown. */
    gates?: Array<string>;
    /** Label -> the expression that disables it; every other field must be enabled. */
    disabled?: Array<[label: string, expr: string]>;
  };

  const FIXTURES_DIR = join(
    __dirname,
    "fixtures",
    "number-field-inline-pre-merge",
  );

  const BATCHES: Batch[] = [
    {
      name: "image-to-ascii — AsciiRenderControls",
      slice: join(
        FIXTURES_DIR,
        "image-to-ascii--AsciiRenderControls.numeric-blocks.jsx",
      ),
      card: join(
        ROOT,
        "src",
        "features",
        "image-to-ascii",
        "components",
        "AsciiRenderControls.tsx",
      ),
      fields: [
        { label: "Size Width", min: 8, max: 240, step: undefined },
        { label: "Size Height", min: 8, max: 240, step: undefined },
        { label: "Scale X", min: 0.1, max: 3, step: 0.1 },
        { label: "Scale Y", min: 0.1, max: 3, step: 0.1 },
      ],
      fallbacks: [
        ["Number(event.target.value) || 8", 2],
        ["Number(event.target.value) || 1", 2],
      ],
      wiring: [
        ["Size Width", 'onUpdateSetting("width"'],
        ["Size Height", 'onUpdateSetting("height"'],
        ["Scale X", 'onUpdateSetting("scaleX"'],
        ["Scale Y", 'onUpdateSetting("scaleY"'],
      ],
    },
    {
      name: "html-to-image — HtmlViewportControls",
      slice: join(
        FIXTURES_DIR,
        "html-to-image--HtmlViewportControls.custom-size-blocks.jsx",
      ),
      card: join(
        ROOT,
        "src",
        "features",
        "html-to-image",
        "components",
        "HtmlViewportControls.tsx",
      ),
      fields: [
        { label: "Custom width", min: 320, max: 2200, step: undefined },
        { label: "Custom height", min: 320, max: 2400, step: undefined },
      ],
      fallbacks: [
        ["Number(event.target.value) || 1280", 1],
        ["Number(event.target.value) || 900", 1],
      ],
      wiring: [
        ["Custom width", "onCustomWidthChange"],
        ["Custom height", "onCustomHeightChange"],
      ],
      // Both fields sit behind the preset that asks for them, so dropping the
      // gate would put two new controls on every visitor's screen.
      gates: ['widthPreset === "custom"', 'heightPreset === "custom"'],
    },
    {
      name: "image-to-emoji-mosaic — EmojiMatchControls",
      slice: join(
        FIXTURES_DIR,
        "image-to-emoji-mosaic--EmojiMatchControls.grid-block.jsx",
      ),
      card: join(
        ROOT,
        "src",
        "features",
        "image-to-emoji-mosaic",
        "components",
        "EmojiMatchControls.tsx",
      ),
      fields: [
        { label: "Columns", min: 8, max: 120, step: undefined },
        { label: "Rows", min: 8, max: 120, step: undefined },
      ],
      fallbacks: [
        ["Number(event.target.value) || 8", 2],
      ],
      wiring: [
        ["Columns", 'onUpdateSetting("columns"'],
        ["Rows", 'onUpdateSetting("rows"'],
      ],
      // The first route to reach the control's `disabled` limb: the aspect-ratio
      // lock computes rows from the source image, so the field is inert while the
      // lock is on. Dropping it would hand back a control that writes a value the
      // renderer then ignores.
      disabled: [["Rows", "disabled={settings.preserveAspectRatio}"]],
    },
    {
      name: "advanced-cropper — CropSettingsCard",
      slice: join(
        FIXTURES_DIR,
        "advanced-cropper--CropSettingsCard.output-width-block.jsx",
      ),
      card: join(
        ROOT,
        "src",
        "features",
        "advanced-cropper",
        "components",
        "CropSettingsCard.tsx",
      ),
      fields: [{ label: "Output Width", min: 256, max: 3000, step: undefined }],
      fallbacks: [["Number(event.target.value) || 1200", 1]],
      wiring: [["Output Width", 'onUpdateSetting("outputWidth"']],
    },
    {
      name: "svg-converter — SvgSettingsCard",
      slice: join(
        FIXTURES_DIR,
        "svg-converter--SvgSettingsCard.width-height-block.jsx",
      ),
      card: join(
        ROOT,
        "src",
        "features",
        "svg-converter",
        "components",
        "SvgSettingsCard.tsx",
      ),
      // The only pair in the family that declares no bounds, because the
      // converter accepts any finite size of at least a pixel and the card has
      // never promised anything wider. Inventing a `min`/`max` here to match the
      // other batches would be a policy the artifact does not implement.
      fields: [
        { label: "Width", min: undefined, max: undefined, step: undefined },
        { label: "Height", min: undefined, max: undefined, step: undefined },
      ],
      fallbacks: [
        ["onWidthChange(Number(e.target.value))", 1],
        ["onHeightChange(Number(e.target.value))", 1],
      ],
      wiring: [
        ["Width", "onWidthChange"],
        ["Height", "onHeightChange"],
      ],
    },
  ];

  type Declared = {
    label: string;
    min: number | undefined;
    max: number | undefined;
    step: number | undefined;
  };

  const num = (raw: string | undefined): number | undefined =>
    raw === undefined ? undefined : Number(raw);

  /** Labels and input attributes, in document order, from frozen JSX. */
  function declaredBySlice(source: string): Declared[] {
    const labels = [
      ...source.matchAll(/>\s*([A-Za-z][A-Za-z ]*?)\s*<\/label>/g),
    ].map((match) => match[1] ?? "");
    return [...source.matchAll(/<input\b[\s\S]*?\/>/g)].map((match, index) => ({
      label: labels[index] ?? "",
      min: num(/min="([^"]+)"/.exec(match[0])?.[1]),
      max: num(/max="([^"]+)"/.exec(match[0])?.[1]),
      step: num(/step="([^"]+)"/.exec(match[0])?.[1]),
    }));
  }

  /** The same shape read off the `<NumberField …>` props of a live consumer. */
  function declaredByCard(source: string): Declared[] {
    return [...source.matchAll(/<NumberField\b[\s\S]*?\/>/g)].map((match) => ({
      label: /label="([^"]+)"/.exec(match[0])?.[1] ?? "",
      min: num(/min=\{([0-9.]+)\}/.exec(match[0])?.[1]),
      max: num(/max=\{([0-9.]+)\}/.exec(match[0])?.[1]),
      step: num(/step=\{([0-9.]+)\}/.exec(match[0])?.[1]),
    }));
  }

  /** Every inline `type="number"` under src/features, counted per file. */
  function inlineInputsByFile(): Map<string, number> {
    const found = new Map<string, number>();
    const walk = (directory: string): void => {
      readdirSync(directory, { withFileTypes: true }).forEach((entry) => {
        const full = join(directory, entry.name);
        if (entry.isDirectory()) {
          walk(full);
          return;
        }
        if (!entry.name.endsWith(".tsx")) return;
        const hits = readFileSync(full, "utf8").match(/type="number"/g);
        if (hits) {
          found.set(relative(ROOT, full).split(sep).join("/"), hits.length);
        }
      });
    };
    walk(join(ROOT, "src", "features"));
    return found;
  }

  it("freezes each deleted inline block with its defects on its own bytes", () => {
    BATCHES.forEach((batch) => {
      const slice = readFileSync(batch.slice, "utf8");

      expect(declaredBySlice(slice), `${batch.name} declares these fields`).toEqual(
        batch.fields,
      );

      // The nameless-label defect, pinned on the original bytes.
      expect(slice, `${batch.name} linked no label`).not.toContain("htmlFor");
      expect(slice, `${batch.name} emitted no id`).not.toContain("id=");
      // The fallback that made each field unclearable, counted per magic number.
      batch.fallbacks.forEach(([guard, times]) => {
        const pattern = new RegExp(
          guard.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
          "g",
        );
        expect(slice.match(pattern), `${batch.name}: ${guard}`).toHaveLength(times);
      });
      // The third defect (bounds never enforced) is behavioural and is pinned in
      // the browser spec, where a person can actually reach it.
    });
  });

  it("keeps every attribute the deleted markup declared and drops the fallbacks", () => {
    BATCHES.forEach((batch) => {
      const card = readFileSync(batch.card, "utf8");
      const slice = readFileSync(batch.slice, "utf8");

      expect(
        declaredByCard(card),
        `${batch.name}: same labels and bounds`,
      ).toEqual(declaredBySlice(slice));

      const sites = batch.fields.length;
      expect(card.match(/<NumberField\b/g), `${batch.name}: ${sites} sites`).toHaveLength(
        sites,
      );
      expect(card, `${batch.name} owns no input markup any more`).not.toContain(
        'type="number"',
      );
      // The fallbacks are gone, so an empty field is no longer rewritten to a
      // magic number. Asserted per magic number, not as one combined pattern.
      batch.fallbacks.forEach(([guard]) => {
        expect(card, `${batch.name}: ${guard} removed`).not.toContain(guard);
      });
      expect(card, `${batch.name} imports the shared control`).toContain(
        'from "../../../shared/ui/NumberField.tsx"',
      );
    });
  });

  // A collapsed clone has one more way to break than its attributes: a field can
  // keep its label and its bounds and still write into the neighbouring
  // dimension's state. Nothing in the rendered markup or the attribute ledger
  // would show that, so the pairing is pinned here as well as in the browser.
  it("routes each label to the state its own card wired it to", () => {
    BATCHES.forEach((batch) => {
      const card = readFileSync(batch.card, "utf8");
      const blocks = [...card.matchAll(/<NumberField\b[\s\S]*?\/>/g)].map(
        (match) => match[0],
      );
      expect(
        blocks,
        `${batch.name}: one call site per field`,
      ).toHaveLength(batch.fields.length);

      batch.wiring.forEach(([label, handler]) => {
        const block =
          blocks.find((source) => source.includes(`label="${label}"`)) ?? "";
        expect(block, `${batch.name}: ${label} is a NumberField`).not.toBe("");
        expect(block, `${batch.name}: ${label} -> ${handler}`).toContain(
          handler,
        );
      });

      const handlers = batch.wiring.map(([, handler]) => handler);
      expect(
        new Set(handlers).size,
        `${batch.name}: no two fields share one setter`,
      ).toBe(handlers.length);

      // `html-to-image` renders its pair behind the preset that asks for it.
      // Nothing in the attribute ledger would notice a dropped gate, and the
      // fields are otherwise identical, so the condition is pinned at both ends
      // of the equivalence: the frozen slice declared it, the card still has it.
      (batch.gates ?? []).forEach((gate) => {
        const slice = readFileSync(batch.slice, "utf8");
        expect(
          slice.split(gate).length - 1,
          `${batch.name}: the deleted markup gated on ${gate}`,
        ).toBe(1);
        expect(
          readFileSync(batch.card, "utf8").split(gate).length - 1,
          `${batch.name}: the migrated card still gates on ${gate}`,
        ).toBe(1);
      });

      // A disabled limb is the other thing a collapse can lose without changing
      // a single visible attribute: the field still accepts a number, the
      // renderer just stops using it. Pinned at both ends like the gates, and
      // pinned *negatively* — a `disabled` that leaks onto an enabled sibling
      // silently removes a control from the page.
      (batch.disabled ?? []).forEach(([label, expr]) => {
        const slice = readFileSync(batch.slice, "utf8");
        expect(
          slice.split(expr).length - 1,
          `${batch.name}: the deleted markup disabled ${label} with ${expr}`,
        ).toBe(1);
        const block = blocks.find((source) => source.includes(`label="${label}"`));
        expect(block, `${batch.name}: ${label} stays disabled`).toContain(expr);
      });
      batch.fields.forEach(({ label }) => {
        if ((batch.disabled ?? []).some(([disabledLabel]) => disabledLabel === label)) {
          return;
        }
        const block = blocks.find((source) => source.includes(`label="${label}"`));
        expect(block, `${batch.name}: ${label} is not disabled`).not.toContain(
          "disabled",
        );
      });
    });
  });

  it("pins the residual inline census so a batch shrinks it deliberately", () => {
    // Empty from batch 5 onward: every `type="number"` under src/features is on
    // the shared control, so this arm no longer tracks a to-do list — it refuses
    // a new inline input, which is the same claim the next batch would have had
    // to make. The one file it may still name is the control itself, and that
    // lives under src/shared, outside the walk.
    expect([...inlineInputsByFile()].sort()).toEqual([]);
  });
});
