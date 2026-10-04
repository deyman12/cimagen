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

/** A declared field as the frozen markup wrote it: it may also have welded the
 *  live value into the label text, which the migration unpins by design, and it
 *  may have carried a spacing class of its own, which the migration drops. */
type FrozenField = Declared & {
  welded?: string;
  localClass?: string;
  /** The fallback a call site had to gain because the deleted markup passed a
   *  possibly-undefined expression where the shared control requires a number.
   *  Recorded as a difference, not smoothed into the slice. */
  addedGuard?: string;
};

type Batch = {
  /** `<feature> — <file>` label used in assertion messages. */
  name: string;
  card: string;
  /** The frozen `git show HEAD:` blocks, in the card's document order. */
  slices: string[];
  fields: FrozenField[];
  /** Label -> the call the deleted markup used to write state; the card must keep it. */
  wiring: Array<[label: string, writes: string]>;
  /** Conditions the card renders each field behind; absent means always shown. */
  gates?: Array<string>;
};

/** The slice text of a batch, blocks concatenated in document order. */
function sliceText(batch: Batch): string {
  return batch.slices.map(read).join("\n");
}

/** Whitespace runs collapsed, so a JSX expression split over source lines is
 *  counted as the same gate on both ends. */
function flattened(source: string): string {
  return source.replace(/\s+/g, " ");
}

/** The comparable half of a frozen field — what the card must still declare. */
function comparable(field: FrozenField): Declared {
  return {
    label: field.label,
    min: field.min,
    max: field.max,
    step: field.step,
    value: field.value,
  };
}

/** The declared field as the frozen markup wrote it, guard excluded: the guard
 *  describes what the card had to gain, not what the deleted bytes declared. The
 *  fold arm owns the guard itself. */
function asFrozen(field: FrozenField): FrozenField & { addedGuard?: undefined } {
  return {
    label: field.label,
    min: field.min,
    max: field.max,
    step: field.step,
    value: field.value,
    welded: field.welded,
    localClass: field.localClass,
    addedGuard: undefined,
  };
}

const BATCHES: Batch[] = [
  {
    name: "app-icon-generator — AppIconSettingsCard",
    slices: [
      join(
        FIXTURES_DIR,
        "app-icon-generator--AppIconSettingsCard.image-scale-block.jsx",
      ),
    ],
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
    // The slider whose value reaches the icon geometry itself, measured as
    // 192² − (192·zoom)² of untouched background in
    // `tests/tools/shared-range-field.spec.ts`.
    wiring: [["Image Scale", "onZoomChange"]],
  },
  {
    name: "svg-converter — SvgSettingsCard",
    slices: [
      join(
        FIXTURES_DIR,
        "svg-converter--SvgSettingsCard.trace-sliders-block.jsx",
      ),
    ],
    card: join(
      ROOT,
      "src",
      "features",
      "svg-converter",
      "components",
      "SvgSettingsCard.tsx",
    ),
    // All three welded their live value into the label text and declared no
    // `step`. The second is measured, not assumed: with no step attribute the
    // browser moved this slider by exactly 1 per arrow key (probe
    // `.scratch/probe-svg-ranges.mjs`: 8 → 9 → 10), which is the shared
    // control's own default — so omitting `step` here preserves behaviour
    // rather than silently changing it.
    fields: [
      { label: "Colors", min: "2", max: "32", step: undefined, value: "colors", welded: "colors" },
      { label: "Smoothing", min: "0", max: "10", step: undefined, value: "smoothing", welded: "smoothing" },
      { label: "Detail", min: "1", max: "10", step: undefined, value: "detail", welded: "detail" },
    ],
    // Each of the three reaches the exported document, and the route's own
    // functional tests observe it there: Colors is the emitted layer count,
    // Smoothing the vertex total, Detail the contour-retention floor
    // (`svg-converter.spec.ts:201`, `:262`, `:298`).
    wiring: [
      ["Colors", "onColorsChange"],
      ["Smoothing", "onSmoothingChange"],
      ["Detail", "onDetailChange"],
    ],
  },
  {
    name: "watermark-tool — WatermarkImageLayerSettings",
    slices: [
      join(
        FIXTURES_DIR,
        "watermark-tool--WatermarkImageLayerSettings.transform-block.jsx",
      ),
    ],
    card: join(
      ROOT,
      "src",
      "features",
      "watermark-tool",
      "components",
      "WatermarkImageLayerSettings.tsx",
    ),
    // The drawer whose label WRAPS its input, so this batch is the first
    // consumer of the nested-`<input>` stripping in `declaredBySlice` and the
    // first real test of `localClass`. All three declared `w-full mt-2`; the
    // control ships `w-full`, so `mt-2` is dropped as the accidental local
    // deviation it is. Unlike batches A and B these three were already named —
    // measured, not assumed, see the per-shape note in the first arm — so the
    // claim this batch makes is the readout, which none of them had.
    // All three declare a step, and the probe measured each browser increment
    // against it (Scale 1 → 1.05, Rotation 0 → 1), so each is carried over
    // explicitly rather than left to the control's default.
    fields: [
      { label: "Scale", min: "0.2", max: "3", step: "0.05", value: "layer.scale || 1", localClass: "mt-2" },
      { label: "Opacity", min: "0.05", max: "1", step: "0.01", value: "layer.opacity || 1", localClass: "mt-2" },
      { label: "Rotation", min: "-45", max: "45", step: "1", value: "layer.rotation || 0", localClass: "mt-2" },
    ],
    // One `onChange` prop patches three different keys, so the wiring claim is
    // the key, not the handler name — "onChange" for all three would pass even
    // if every slider wrote into the same state.
    wiring: [
      ["Scale", "scale: value"],
      ["Opacity", "opacity: value"],
      ["Rotation", "rotation: value"],
    ],
  },
  {
    name: "watermark-tool — WatermarkTextLayerSettings",
    slices: [
      join(
        FIXTURES_DIR,
        "watermark-tool--WatermarkTextLayerSettings.size-opacity-block.jsx",
      ),
      join(
        FIXTURES_DIR,
        "watermark-tool--WatermarkTextLayerSettings.rotation-spacing-block.jsx",
      ),
      join(
        FIXTURES_DIR,
        "watermark-tool--WatermarkTextLayerSettings.stamp-block.jsx",
      ),
      join(
        FIXTURES_DIR,
        "watermark-tool--WatermarkTextLayerSettings.pattern-block.jsx",
      ),
    ],
    card: join(
      ROOT,
      "src",
      "features",
      "watermark-tool",
      "components",
      "WatermarkTextLayerSettings.tsx",
    ),
    // This drawer carries BOTH label shapes, so C1's finding does not cover it.
    // Measured per input before editing (probe
    // `.scratch/probe-watermark-text-ranges.mjs`, four shapes: text / Stamp /
    // Social Media / Pattern): Font Size and Opacity are the label-ABOVE shape —
    // `input.labels.length === 0` and `getByRole("slider", {name, exact}) === 0`
    // — i.e. genuinely nameless sliders, the same defect batches A and B fixed.
    // The other six nest their input inside the label and each returned exactly
    // 1 bound label and 1 name match, so for those six the claim is only the
    // readout, which none of the eight had (`aria-valuetext` null and no value
    // span everywhere). Saying "these were already named" about Font Size would
    // have been a fabricated finding, and saying "these were nameless" about
    // Tile Spacing would have been the same error mirrored.
    // Every step is declared and each increment was measured against it: Tile
    // Spacing moves 48 → 50 (step 2) and Distress Level 0 → 0.02, neither of
    // which the control's own default of 1 would reproduce, so all eight carry
    // `step` explicitly.
    // The size-opacity pair is also the only one here with no local spacing
    // class (it declared `w-full` alone, so `localClass` is undefined and the
    // drop arm has nothing to assert). Its two values are the one genuine
    // contract mismatch in the phase: the deleted markup passed
    // `layer.fontSize` / `layer.opacity`, which `WatermarkLayer` types as
    // optional, straight into `value` — where the shared control requires a
    // number. `|| 42` and `?? 1` are not invented here. They are the renderer's
    // own fallbacks, quoted from the code that decides the artifact
    // (`textWatermark.ts:69` `layer.fontSize || 42`, `:82` `layer.opacity ?? 1`)
    // and the same operators the layer factory uses, so a layer that ever did
    // arrive without these fields shows what gets painted instead of an
    // uncontrolled input. Both halves of that difference are pinned: the fold
    // compares the guarded expression, and the guard is asserted absent from the
    // frozen bytes so nobody can read it as a carry-over.
    fields: [
      { label: "Font Size", min: "16", max: "96", step: "1", value: "layer.fontSize", addedGuard: "layer.fontSize || 42" },
      { label: "Opacity", min: "0.05", max: "1", step: "0.01", value: "layer.opacity", addedGuard: "layer.opacity ?? 1" },
      { label: "Rotation", min: "-45", max: "45", step: "1", value: "layer.rotation || 0", localClass: "mt-2" },
      { label: "Tile Spacing", min: "48", max: "180", step: "2", value: "layer.spacing || 110", localClass: "mt-2" },
      { label: "Border Thickness", min: "1", max: "12", step: "1", value: "layer.borderWidth || 4", localClass: "mt-2" },
      { label: "Distress Level", min: "0", max: "0.6", step: "0.02", value: "layer.distressLevel || 0", localClass: "mt-2" },
      { label: "Density", min: "0.5", max: "2", step: "0.1", value: "layer.density || 1", localClass: "mt-2" },
      { label: "Icon Size", min: "0.4", max: "2", step: "0.05", value: "layer.iconScale || 1", localClass: "mt-2" },
    ],
    // Same shape as C1: one `onChange` prop patching eight different keys, so
    // the claim is the patched key.
    wiring: [
      ["Font Size", "fontSize: value"],
      ["Opacity", "opacity: value"],
      ["Rotation", "rotation: value"],
      ["Tile Spacing", "spacing: value"],
      ["Border Thickness", "borderWidth: value"],
      ["Distress Level", "distressLevel: value"],
      ["Density", "density: value"],
      ["Icon Size", "iconScale: value"],
    ],
    // Four of the eight render only inside a `templateCategory` branch. This is
    // the arm's first real exercise: a collapse that dropped the gate would keep
    // every attribute of the six always-visible sliders intact and simply show
    // Stamp controls to visitors with no stamp layer.
    gates: [
      '{layer.templateCategory === "Stamp" && (',
      '{(layer.templateCategory === "Social Media" || layer.templateCategory === "Pattern") && (',
    ],
  },
  {
    name: "watermark-tool — WatermarkToolPage (position pair)",
    slices: [
      join(
        FIXTURES_DIR,
        "watermark-tool--WatermarkToolPage.position-block.jsx",
      ),
    ],
    card: join(ROOT, "src", "features", "watermark-tool", "WatermarkToolPage.tsx"),
    // Range batch C3. These two were the family's only pair whose `|| default`
    // guard sits on a range that *contains* its fallback: min is 0, the guard is
    // `|| 0.5`, so the legal minimum re-renders as the centre. Measured live in
    // `.scratch/probe-watermark-page-ranges.mjs` — Home on Position X reports
    // `0.5`, then ArrowRight reports `0.51` — and the renderer reads the state
    // the guard did not swallow (`textWatermark.ts:67` `layer.x * canvasWidth`),
    // so the artifact and the thumb disagree. That is EV-142, it predates this
    // batch, and the migration carries the guard verbatim rather than silently
    // exchanging a display defect for a behaviour change (§18). `value` is
    // therefore compared exactly as the frozen bytes wrote it — unlike the C2
    // pair, nothing is added here, and `addedGuard` stays undefined so the fold
    // would fail if someone "fixed" it inside this batch.
    // Both declared `w-full mt-2`; the control ships `w-full`, so the 8 px drop
    // is the same closed decision C1 and C2 recorded.
    fields: [
      { label: "Position X", min: "0", max: "1", step: "0.01", value: "selectedLayer.x || 0.5", localClass: "mt-2" },
      { label: "Position Y", min: "0", max: "1", step: "0.01", value: "selectedLayer.y || 0.5", localClass: "mt-2" },
    ],
    // `updateLayer(selectedLayer.id, {...})` is one handler for the whole editor,
    // so the claim is the patched key again — `onChange` here would pass for any
    // two controls in the file.
    wiring: [
      ["Position X", "x: value"],
      ["Position Y", "y: value"],
    ],
  },
  {
    name: "watermark-tool — WatermarkBatchExportPanel (quality)",
    slices: [
      join(
        FIXTURES_DIR,
        "watermark-tool--WatermarkBatchExportPanel.quality-block.jsx",
      ),
    ],
    card: join(
      ROOT,
      "src",
      "features",
      "watermark-tool",
      "components",
      "WatermarkBatchExportPanel.tsx",
    ),
    // The last genuinely nameless slider of the eighteen: the probe measured
    // `input.labels.length === 0` with a name query of 0 for Quality, while
    // Position X/Y in the file next door measured 1 and 1 because their markup
    // wrapped the input inside the label. So this batch's user-visible claim is
    // the name here and the readout there — one sentence cannot cover both.
    // Its `value={quality}` is a plain required number (`quality: number` in the
    // panel's props, `useState(0.92)` in the hook), so this is the contract with
    // no guard and no local class: `w-full` alone, exactly what ships.
    fields: [
      { label: "Quality", min: "0.5", max: "1", step: "0.01", value: "quality" },
    ],
    // A real setter of its own, unlike the two pairs above.
    wiring: [["Quality", "onQualityChange"]],
  },
];

/** Label text and input attributes, in document order, from frozen JSX. */
/** Splits a label body into the noun and, when the markup welded it in, the
 *  live value expression (`Colors: {colors}`). */
function splitLabel(body: string): { label: string; welded?: string } {
  const welded = /^([^:{}]+):\s*\{([^}]+)\}$/.exec(body.replace(/\s+/g, " ").trim());
  return welded
    ? { label: (welded[1] ?? "").trim(), welded: (welded[2] ?? "").trim() }
    : { label: body };
}

function declaredBySlice(source: string): FrozenField[] {
  // The watermark drawers wrap their input inside the label, so a label's own
  // text is only readable once the nested elements are gone. Stripping tags with
  // a regex cannot do it — `onChange={(event) => …}` carries a literal `>`, which
  // is where any `<[^>]*>` scan would stop.
  const withoutInputs = source.replace(/<input\b[\s\S]*?\/>/g, "");
  const labels = [
    ...withoutInputs.matchAll(/<label\b[\s\S]*?>([\s\S]*?)<\/label>/g),
  ].map((match) => splitLabel((match[1] ?? "").replace(/\s+/g, " ").trim()));

  return inputBlocks(source).map((block, index) => ({
    label: labels[index]?.label ?? "",
    welded: labels[index]?.welded,
    localClass: localClassOf(block),
    min: /min="([^"]+)"/.exec(block)?.[1] ?? "",
    max: /max="([^"]+)"/.exec(block)?.[1] ?? "",
    step: /step="([^"]+)"/.exec(block)?.[1],
    value: (/value=\{([^}]+)\}/.exec(block)?.[1] ?? "").trim(),
  }));
}

/** The width class every one of these inputs declared, minus the shared `w-full`.
 *  Anything left is a local deviation the migration drops on purpose. */
function localClassOf(block: string): string | undefined {
  const declared = /className="([^"]*)"/.exec(block)?.[1] ?? "";
  const local = declared.replace(/\bw-full\b/, "").replace(/\s+/g, " ").trim();
  return local === "" ? undefined : local;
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
/**
 * The shared control legitimately owns the product's only range input, so it is
 * the one file the census skips. Everything else that renders one is residue.
 */
const SHARED_CONTROL = "src/shared/ui/RangeField.tsx";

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
      const rel = relative(ROOT, full).split(sep).join("/");
      if (rel === SHARED_CONTROL) return;
      const hits = readFileSync(full, "utf8").match(/type="range"/g);
      if (hits) {
        found.push([rel, hits.length]);
      }
    });
  };
  walk(join(ROOT, "src"));
  return found.sort((a, b) => (a[0]! < b[0]! ? -1 : 1));
}

/** How many `.tsx` files the census walk above actually reads. */
function countScannedTsx(): number {
  let seen = 0;
  const walk = (directory: string): void => {
    readdirSync(directory, { withFileTypes: true }).forEach((entry) => {
      const full = join(directory, entry.name);
      if (entry.isDirectory()) {
        walk(full);
        return;
      }
      if (entry.name.endsWith(".tsx")) seen += 1;
    });
  };
  walk(join(ROOT, "src"));
  return seen;
}

describe("RangeField — inline batches", () => {
  it("freezes each deleted block with its defects on its own bytes", () => {
    BATCHES.forEach((batch) => {
      const slice = sliceText(batch);
      const inputs = inputBlocks(slice);
      expect(inputs, `${batch.name} one frozen input per field`).toHaveLength(
        batch.fields.length,
      );

      expect(
        declaredBySlice(slice),
        `${batch.name} declares these fields`,
      ).toEqual(batch.fields.map(asFrozen));

      inputs.forEach((block) => {
        // One defect is common to every batch: the input carried no `id`, so
        // association could only ever have come from a wrapping label. That is
        // why the claim below is per-shape rather than one blanket sentence —
        // `AppIconSettingsCard` and `SvgSettingsCard` put the label beside the
        // input with nothing joining them, and those sliders had no name at all
        // (measured live: `getByRole("slider", { name: "Colors" })` matched 0,
        // and `^Colors:` matched 0 too). The watermark image drawer nests the
        // input inside the label, so implicit labelling already named those three
        // (`.scratch/probe-watermark-image-ranges.mjs`: `labels.length === 1`).
        // The text drawer is the batch that proves the sentence cannot be about
        // "the watermark drawers" at all: six of its eight nest and were named,
        // and its Font Size / Opacity pair is the sibling shape and measured
        // `labels.length === 0` with a name query of 0
        // (`.scratch/probe-watermark-text-ranges.mjs`). Both shapes are pinned
        // here on the bytes that have no `id` to attach to.
        expect(block, `${batch.name} emitted no id`).not.toContain("id=");
        // The fold the deleted markup compiled by hand, which the control owns
        // after the migration instead.
        expect(
          block,
          `${batch.name} folded the string into a number`,
        ).toContain("Number(");
      });
      expect(slice, `${batch.name} linked no label`).not.toContain("htmlFor");

      // Defect two: nothing in the block displayed the value in its own right,
      // except where the number was welded into the label text instead.
      const welded = batch.fields.filter((field) => field.welded !== undefined);
      if (welded.length === 0) {
        expect(
          slice,
          `${batch.name} rendered no value readout`,
        ).not.toMatch(/<span\b/);
      }
      welded.forEach((field) => {
        expect(
          slice,
          `${batch.name}: ${field.label} showed its value inside the label`,
        ).toContain(`${field.label}: {${field.welded}}`);
      });
    });
  });

  it("keeps every attribute the deleted markup declared", () => {
    BATCHES.forEach((batch) => {
      const card = read(batch.card);

      // What the weld was is a display defect, not a declared input property,
      // so the fold compares the noun and the four input attributes.
      const expected = declaredBySlice(sliceText(batch)).map(
        (frozenField, index) => {
          const declared = comparable(frozenField);
          const guard = batch.fields[index]?.addedGuard;
          // Where the migration had to resolve an optional number, the card
          // compares against the guarded expression — and the two arms below
          // pin that this is an addition to the call site, not a value the
          // deleted markup already had.
          return guard === undefined
            ? declared
            : { ...declared, value: guard };
        },
      );
      expect(
        declaredByCard(card),
        `${batch.name}: same labels, bounds and state`,
      ).toEqual(expected);

      batch.fields.forEach((field) => {
        if (field.addedGuard === undefined) return;
        expect(
          card,
          `${batch.name}: ${field.label} really resolves its value`,
        ).toContain(`value={${field.addedGuard}}`);
        expect(
          sliceText(batch),
          `${batch.name}: ${field.label} is an addition, not a carry-over`,
        ).not.toContain(field.addedGuard);
      });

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
      const gatedSlice = flattened(sliceText(batch));
      const gatedCard = flattened(read(batch.card));
      (batch.gates ?? []).forEach((gate) => {
        expect(
          gatedSlice.split(gate).length - 1,
          `${batch.name}: the deleted markup gated on ${gate}`,
        ).toBe(1);
        expect(
          gatedCard.split(gate).length - 1,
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
      const raws = inputBlocks(sliceText(batch));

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
        // An omitted `step` renders the family default of 1, which is what the
        // browser already did to those inputs: measured on the pre-migration
        // svg-converter surface, no step attribute and one ArrowRight moving
        // Colors 8 → 9 → 10. Same behaviour, one more attribute — and the
        // batch's browser leg re-pins the increment rather than trusting it.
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
        // The control ships exactly `w-full h-6`: the width is what every
        // original declared, the height is the IN-07 touch floor (a UA range box
        // is 16 px, under WCAG 2.5.8's 24 px). Where the deleted markup declared
        // anything more, that extra is a local spacing deviation, and the
        // migration drops it rather than buying it a prop — so the drop is
        // asserted, not quietly folded into a byte comparison that would fail.
        expect(
          /class="([^"]*)"/.exec(input)?.[1],
          `${batch.name}: ${field.label} renders the shared slider classes`,
        ).toBe("w-full h-6");
        if (field.localClass !== undefined) {
          expect(
            input,
            `${batch.name}: ${field.label} drops its local ${field.localClass}`,
          ).not.toContain(field.localClass);
          expect(
            original,
            `${batch.name}: ${field.label} really did declare ${field.localClass}`,
          ).toContain(field.localClass);
        }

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
    // Fifteen of the eighteen sliders displayed no value at all; the other
    // three displayed it welded into the label text. The readout is a
    // deliberate addition either way, so it is claimed on its own rather than
    // folded into the byte comparison above — and claimed per field, because a
    // welded label is exactly the shape that would pass a one-field test.
    const shared = await loadShared();

    for (const batch of BATCHES) {
      for (const field of batch.fields) {
        const shown = field.step === undefined ? 7 : 1.25;
        const rendered = markup(shared, {
          label: field.label,
          min: Number(field.min),
          max: Number(field.max),
          step: field.step === undefined ? undefined : Number(field.step),
          value: shown,
          onChange: () => undefined,
        });

        expect(
          rendered,
          `${batch.name}: ${field.label} is the label alone`,
        ).toContain(`>${field.label}</label>`);
        expect(
          rendered,
          `${batch.name}: ${field.label} reads out ${shown}`,
        ).toMatch(new RegExp(`<span[^>]*>${String(shown).replace(/\./g, "\\.")}</span>`));
      }
    }

    // The un-welding is a user-visible change, so it is pinned as one: the card
    // no longer writes the number inside the label, and says the noun instead.
    BATCHES.forEach((batch) => {
      const card = read(batch.card);
      batch.fields
        .filter((field) => field.welded !== undefined)
        .forEach((field) => {
          expect(
            card,
            `${batch.name}: ${field.label} no longer welds the value into its label`,
          ).not.toContain(`${field.label}: {`);
          expect(
            card,
            `${batch.name}: ${field.label} keeps its state`,
          ).toContain(`value={${field.welded}}`);
        });
    });
  });

  it("refuses any hand-written range input left in the product", () => {
    // Range batch C3 emptied this list, so the arm changes shape rather than
    // shrinking: it used to name the files still to migrate, and from here it can
    // only ever be satisfied by none. That is the terminal form the numeric
    // family reached for the same reason (`toEqual([])`, `reports/59`) — a list
    // arm at zero would pass equally well if the walk broke and found nothing,
    // which is the exact failure mode this phase has to guard against. The walk
    // below is therefore pinned non-vacuous as well as empty: it must still see
    // the `.tsx` files it is supposed to be reading, and the shared control must
    // still hold the one `type="range"` in the tree.
    //
    // The walk covers all of `src`, not just `src/features`. C3 was the batch that
    // made the difference worth closing: with the residue list empty, a guard that
    // only reads the feature tree would silently allow a hand-written slider in
    // `src/app` or in a new shared component, and the CHANGELOG's claim that every
    // slider is on the shared control needs to be true of the product, not of a
    // subdirectory.
    expect(inlineRangesByFile()).toEqual([]);

    const scanned = countScannedTsx();
    expect(
      scanned,
      "the census walk still sees the source tree it is guarding",
    ).toBeGreaterThan(200);
    expect(
      readFileSync(join(ROOT, "src", "shared", "ui", "RangeField.tsx"), "utf8").match(
        /type="range"/g,
      )?.length,
      "the shared control is the only range input in the product",
    ).toBe(1);
  });
});
