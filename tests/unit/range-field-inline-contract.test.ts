import { readFileSync, readdirSync } from "node:fs";
import { join, relative, sep } from "node:path";

import { createElement, type FunctionComponent } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

/**
 * IN-01 item 3: the eighteen `type="range"` inputs that settings cards still
 * wrote by hand are migrated onto the canonical control
 * (`src/shared/ui/RangeField.tsx`), the same way
 * `number-field-contract.test.ts` migrated the inline numeric fields.
 *
 * These are not component clones, so a batch cannot be frozen as an `R100`
 * rename: the deleted markup is sliced out verbatim with
 * `git show HEAD:<path>` into `fixtures/range-field-inline-pre-merge/` and
 * pinned here. The equivalence permit is that everything the slice declared
 * about the *input* survives — label text, `min`, `max`, `step`, the state it
 * reads, the state it writes, any conditional it sat behind — while the defects
 * it carried do not.
 *
 * The census was re-measured rather than inherited from the roadmap. Two of its
 * findings decided the shape of this batch:
 *
 * 1. Not one of the eighteen used a `disabled` limb and not one needed a
 *    feature-local class, so `RangeField` is adopted exactly as it ships.
 *    Inventing a prop to preserve an accidental local shape is what the loop
 *    forbids.
 * 2. The naming and the readout were measured per input, not assumed. Eleven of
 *    the eighteen named the slider only by nesting the input inside the
 *    `<label>`. Seven wrote the label above the input with no `htmlFor` and no
 *    `id`, so they announced nothing; three of those seven also welded the
 *    number into the label text (`Colors: {colors}`) and omitted `step`.
 *    Fifteen displayed no value at all. The control already fixes all of this —
 *    `htmlFor`/`useId` for the name, a `<span>` readout for the value — so the
 *    migration is what changes them, and each change is pinned below as a
 *    deliberate addition rather than folded away into a byte comparison.
 *
 * Rendered behaviour — a real key press moving a real exported artifact — is the
 * browser suite's job: `tests/tools/shared-range-field.spec.ts`.
 */

const ROOT = join(__dirname, "..", "..");
const FIXTURES_DIR = join(
  __dirname,
  "fixtures",
  "range-field-inline-pre-merge",
);
const SHARED_PATH = join(ROOT, "src", "shared", "ui", "RangeField.tsx");

type Props = Record<string, unknown>;

function markup(component: FunctionComponent<Props>, props: Props): string {
  return renderToStaticMarkup(createElement(component, props));
}

const loadShared = async (): Promise<FunctionComponent<Props>> =>
  (await import(SHARED_PATH.replace(/\\/g, "/"))).default as
    FunctionComponent<Props>;

/** Strips CR so a golden sliced from a CRLF working tree parses like the card. */
function read(path: string): string {
  return readFileSync(path, "utf8").replace(/\r\n/g, "\n");
}

type Declared = {
  label: string;
  min: string;
  max: string;
  step: string | undefined;
  /** The state expression the input read, verbatim from the markup. */
  value: string;
};

type Batch = {
  /** `<feature> — <file>` label used in assertion messages. */
  name: string;
  slice: string;
  card: string;
  fields: Declared[];
  /** Label -> the call the deleted markup used to write state; the card must keep it. */
  wiring: Array<[label: string, writes: string]>;
  /** Conditions the card renders each field behind; absent means always shown. */
  gates?: Array<string>;
  /** Labels whose deleted markup welded the number into the label text. */
  valueInLabel?: Array<string>;
};

const BATCHES: Batch[] = [
  {
    name: "app-icon-generator — AppIconSettingsCard",
    slice: join(
      FIXTURES_DIR,
      "app-icon-generator--AppIconSettingsCard.image-scale-block.jsx",
    ),
    card: join(
      ROOT,
      "src",
      "features",
      "app-icon-generator",
      "components",
      "AppIconSettingsCard.tsx",
    ),
    fields: [
      {
        label: "Image Scale",
        min: "0.5",
        max: "1.5",
        step: "0.01",
        value: "zoom",
      },
    ],
    // The one slider in this phase whose value reaches the exported artifact:
    // `zoom` is the scale the icon set is drawn with.
    wiring: [["Image Scale", "onZoomChange"]],
  },
];

/** Label text and input attributes, in document order, from frozen JSX. */
function declaredBySlice(source: string): Declared[] {
  const labels = [
    ...source.matchAll(/>\s*([A-Za-z][A-Za-z0-9 /&().-]*?)\s*<\/label>/g),
  ].map((match) => (match[1] ?? "").trim());

  return inputBlocks(source).map((block, index) => ({
    label: labels[index] ?? "",
    min: /min="([^"]+)"/.exec(block)?.[1] ?? "",
    max: /max="([^"]+)"/.exec(block)?.[1] ?? "",
    step: /step="([^"]+)"/.exec(block)?.[1],
    value: (/value=\{([^}]+)\}/.exec(block)?.[1] ?? "").trim(),
  }));
}

/** The same shape read off the `<RangeField …>` props of a live consumer. */
function declaredByCard(source: string): Declared[] {
  return sitesIn(source).map((block) => ({
    label: /label="([^"]+)"/.exec(block)?.[1] ?? "",
    min: /min=\{([^}]+)\}/.exec(block)?.[1] ?? "",
    max: /max=\{([^}]+)\}/.exec(block)?.[1] ?? "",
    step: /step=\{([^}]+)\}/.exec(block)?.[1],
    value: (/value=\{([^}]+)\}/.exec(block)?.[1] ?? "").trim(),
  }));
}

function inputBlocks(source: string): string[] {
  return [...source.matchAll(/<input\b[\s\S]*?\/>/g)].map((m) => m[0] ?? "");
}

/** The `<RangeField …>` call sites of a migrated card, in document order. */
function sitesIn(source: string): string[] {
  return [...source.matchAll(/<RangeField\b[\s\S]*?\/>/g)].map((m) => m[0] ?? "");
}

/** Every hand-written `type="range"` under src/features, counted per file. */
function inlineRangesByFile(): Array<[string, number]> {
  const found: Array<[string, number]> = [];
  const walk = (directory: string): void => {
    readdirSync(directory, { withFileTypes: true }).forEach((entry) => {
      const full = join(directory, entry.name);
      if (entry.isDirectory()) {
        walk(full);
        return;
      }
      if (!entry.name.endsWith(".tsx")) return;
      const hits = readFileSync(full, "utf8").match(/type="range"/g);
      if (hits) {
        found.push([relative(ROOT, full).split(sep).join("/"), hits.length]);
      }
    });
  };
  walk(join(ROOT, "src", "features"));
  return found.sort((a, b) => (a[0]! < b[0]! ? -1 : 1));
}

describe("RangeField — inline batches", () => {
  it("freezes each deleted block with its defects on its own bytes", () => {
    BATCHES.forEach((batch) => {
      const slice = read(batch.slice);
      const inputs = inputBlocks(slice);
      expect(inputs, `${batch.name} one frozen input per field`).toHaveLength(
        batch.fields.length,
      );

      expect(
        declaredBySlice(slice),
        `${batch.name} declares these fields`,
      ).toEqual(batch.fields);

      inputs.forEach((block) => {
        // Defect one, pinned on the original bytes: the label never targeted
        // the input, so the slider had no accessible name.
        expect(block, `${batch.name} emitted no id`).not.toContain("id=");
        // The fold the deleted markup compiled by hand, which the control owns
        // after the migration instead.
        expect(
          block,
          `${batch.name} folded the string into a number`,
        ).toContain("Number(");
      });
      expect(slice, `${batch.name} linked no label`).not.toContain("htmlFor");

      // Defect two: nothing in the block displayed the value, except where the
      // number was welded into the label text instead.
      const welded = batch.valueInLabel ?? [];
      if (welded.length === 0) {
        expect(
          slice,
          `${batch.name} rendered no value readout`,
        ).not.toMatch(/<span\b/);
      }
      welded.forEach((label) => {
        expect(
          slice,
          `${batch.name}: ${label} showed its value inside the label`,
        ).toContain(label);
      });
    });
  });

  it("keeps every attribute the deleted markup declared", () => {
    BATCHES.forEach((batch) => {
      const card = read(batch.card);
      const slice = read(batch.slice);

      expect(
        declaredByCard(card),
        `${batch.name}: same labels, bounds and state`,
      ).toEqual(declaredBySlice(slice));

      expect(
        sitesIn(card),
        `${batch.name}: one call site per field`,
      ).toHaveLength(batch.fields.length);

      expect(card, `${batch.name} owns no range markup any more`).not.toContain(
        'type="range"',
      );
      expect(card, `${batch.name} imports the shared control`).toContain(
        "shared/ui/RangeField.tsx",
      );
    });
  });

  it("routes each label to the state its own card wired it to", () => {
    BATCHES.forEach((batch) => {
      const card = read(batch.card);
      const blocks = sitesIn(card);

      batch.wiring.forEach(([label, writes]) => {
        const block =
          blocks.find((source) => source.includes(`label="${label}"`)) ?? "";
        expect(block, `${batch.name}: ${label} is a RangeField`).not.toBe("");
        expect(block, `${batch.name}: ${label} -> ${writes}`).toContain(writes);
      });

      const writes = batch.wiring.map(([, write]) => write);
      expect(
        new Set(writes).size,
        `${batch.name}: no two sliders share one setter`,
      ).toBe(writes.length);

      // A gate is the thing a collapse can lose without changing one visible
      // attribute: the control renders and moves, and the row it was hidden
      // behind appears for every visitor. Pinned at both ends.
      (batch.gates ?? []).forEach((gate) => {
        expect(
          read(batch.slice).split(gate).length - 1,
          `${batch.name}: the deleted markup gated on ${gate}`,
        ).toBe(1);
        expect(
          card.split(gate).length - 1,
          `${batch.name}: the migrated card still gates on ${gate}`,
        ).toBe(1);
      });
    });
  });

  it("leaves the string-to-number fold inside the control", () => {
    // Re-folding at the call site is how a migration quietly reintroduces a
    // per-feature deviation the shared control exists to remove.
    BATCHES.forEach((batch) => {
      sitesIn(read(batch.card)).forEach((block) => {
        expect(block, "no hand-rolled Number() at the call site").not.toContain(
          "Number(",
        );
      });
    });
  });

  it("renders the declared input through the shared control", async () => {
    const shared = await loadShared();

    for (const batch of BATCHES) {
      const raws = inputBlocks(read(batch.slice));

      for (const [index, field] of batch.fields.entries()) {
        const original = raws[index] ?? "";
        const rendered = markup(shared, {
          label: field.label,
          min: Number(field.min),
          max: Number(field.max),
          step: field.step === undefined ? undefined : Number(field.step),
          value: 0.75,
          onChange: () => undefined,
        });
        const input = /<input\b[^>]*>/.exec(rendered)?.[0] ?? "";
        // An omitted `step` is the family default of 1, which the control also
        // defaults — the same behaviour, not a new decision.
        const expectedStep = field.step ?? "1";

        expect(input, `${batch.name}: ${field.label} keeps type`).toContain(
          'type="range"',
        );
        expect(input, `${batch.name}: ${field.label} keeps min`).toContain(
          `min="${field.min}"`,
        );
        expect(input, `${batch.name}: ${field.label} keeps max`).toContain(
          `max="${field.max}"`,
        );
        expect(
          input,
          `${batch.name}: ${field.label} keeps step ${expectedStep}`,
        ).toContain(`step="${expectedStep}"`);
        expect(
          /class="([^"]*)"/.exec(input)?.[1],
          `${batch.name}: ${field.label} keeps its width class`,
        ).toBe(/className="([^"]*)"/.exec(original)?.[1] ?? "");

        // The defect that cannot be folded away: the original input had no id,
        // so no label could name it. The rendered one does, and is named.
        expect(original, `${batch.name} original had no id`).not.toContain(
          "id=",
        );
        const htmlFor = /<label[^>]*\sfor="([^"]+)"/.exec(rendered)?.[1];
        const inputId = /<input[^>]*\sid="([^"]+)"/.exec(rendered)?.[1];
        expect(inputId, `${batch.name}: ${field.label} is targeted`).toBe(
          htmlFor,
        );
      }
    }
  });

  it("shows the value the control moved to", async () => {
    // Fifteen of the eighteen sliders displayed nothing. The readout is a
    // deliberate addition, so it is claimed on its own rather than folded into
    // the byte comparison above.
    const shared = await loadShared();
    const rendered = markup(shared, {
      label: "Image Scale",
      min: 0.5,
      max: 1.5,
      step: 0.01,
      value: 1.25,
      onChange: () => undefined,
    });

    expect(rendered, "the label stands alone").toContain(">Image Scale</label>");
    expect(rendered, "the number is visible beside it").toMatch(
      /<span[^>]*>1\.25<\/span>/,
    );
  });

  it("pins the residual inline census so a batch shrinks it deliberately", () => {
    // Batch A of four. Every file left here is a later batch of this same phase;
    // the last one empties the list and from then on this arm refuses a new
    // hand-written slider. The shared control keeps its own `type="range"` under
    // src/shared, outside this walk.
    expect(inlineRangesByFile()).toEqual([
      ["src/features/svg-converter/components/SvgSettingsCard.tsx", 3],
      ["src/features/watermark-tool/WatermarkToolPage.tsx", 2],
      [
        "src/features/watermark-tool/components/WatermarkBatchExportPanel.tsx",
        1,
      ],
      [
        "src/features/watermark-tool/components/WatermarkImageLayerSettings.tsx",
        3,
      ],
      [
        "src/features/watermark-tool/components/WatermarkTextLayerSettings.tsx",
        8,
      ],
    ]);
  });
});
