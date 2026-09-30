import { readFileSync, readdirSync } from "node:fs";
import { join, relative, sep } from "node:path";

import { describe, expect, it, vi } from "vitest";

/**
 * B5: six features each carried their own before/after reveal-slider hook —
 * four exported modules (background-remover, face-blur, image-upscaler,
 * lowres-generator) and two module-local functions inside a preview hook
 * (image-to-line-art, image-to-pixel). They are now one shared implementation.
 *
 * The merge claims to freeze behaviour, so this spec is the proof of that claim
 * rather than a test of the new code: `fixtures/slider-pre-merge/*` holds the
 * six originals verbatim as they stood at `9c58f80`, and every scenario below
 * runs all seven implementations through the same input matrix and compares the
 * traces. Agreement is only meaningful because the goldens are frozen — a edit
 * to the shared hook's arithmetic diverges from all six.
 *
 * React itself is replaced by a recording shim (there is no renderer in this
 * repo's devDependencies, and none is added here): the shim sees every
 * `setPosition` *write* and every pointer-capture call, which is the whole
 * observable surface of this hook. Rendered position is the browser suite's
 * job — `tests/tools/slider-drag.spec.ts`.
 */

const ROOT = join(__dirname, "..", "..");

const sink = vi.hoisted(() => ({ writes: [] as string[] }));

vi.mock("react", () => ({
  useRef: <T,>(initial: T) => ({ current: initial }),
  useState: <T,>(initial: T | (() => T)) => {
    const value = typeof initial === "function" ? (initial as () => T)() : initial;
    return [
      value,
      (next: T | ((prev: T) => T)) => {
        sink.writes.push(String(next));
      },
    ];
  },
}));

type Handlers = {
  onPointerDown: (event: unknown) => void;
  onPointerMove: (event: unknown) => void;
  onPointerUp: (event?: unknown) => void;
  onPointerCancel: (event?: unknown) => void;
};

type SliderViewModel = {
  containerRef: { current: unknown };
  position: number;
  sliderHandlers: Handlers;
};

/* ------------------------------------------------------------------ census */

function sourceFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...sourceFiles(full));
    else if (/\.tsx?$/.test(entry.name)) out.push(full);
  }
  return out.sort();
}

const REL = (file: string): string => relative(ROOT, file).split(sep).join("/");

const ALL_SRC = sourceFiles(join(ROOT, "src"));
const TEXTS = new Map(ALL_SRC.map((f) => [REL(f), readFileSync(f, "utf8")]));

const SHARED = "src/shared/hooks/useBeforeAfterSlider.ts";
const SIX_CALL_SITES = [
  "src/features/background-remover/hooks/useBackgroundRemover.ts",
  "src/features/face-blur/hooks/useFaceBlur.ts",
  "src/features/image-to-line-art/hooks/useLineArtPreview.ts",
  "src/features/image-to-pixel/hooks/usePixelPreview.ts",
  "src/features/image-upscaler/hooks/useImageUpscaler.ts",
  "src/features/lowres-generator/hooks/useLowResPreview.ts",
].sort();

describe("B5 slider ownership census", () => {
  it("has exactly one slider implementation left in src", () => {
    const definers = ALL_SRC.filter((f) =>
      /function use(BeforeAfterSlider|ImageComparisonSlider)\(/.test(
        TEXTS.get(REL(f)) as string,
      ),
    ).map(REL);

    expect(definers, "files that define a slider hook").toEqual([SHARED]);
  });

  it("has no feature-local slider module left", () => {
    const deleted = [
      "src/features/background-remover/hooks/useImageComparisonSlider.ts",
      "src/features/face-blur/hooks/useBeforeAfterSlider.ts",
      "src/features/image-upscaler/hooks/useBeforeAfterSlider.ts",
      "src/features/lowres-generator/hooks/useBeforeAfterSlider.ts",
    ];
    const present = deleted.filter((p) => TEXTS.has(p));
    expect(present, "per-feature slider modules still on disk").toEqual([]);
  });

  it("is imported by exactly the six former owners", () => {
    const importers = ALL_SRC.filter(
      (f) =>
        REL(f) !== SHARED &&
        /import\s+useBeforeAfterSlider\s+from\s+"[^"]*shared\/hooks\/useBeforeAfterSlider\.js"/.test(
          TEXTS.get(REL(f)) as string,
        ),
    ).map(REL);

    expect(importers.sort(), "slider hook call sites").toEqual(SIX_CALL_SITES);
  });

  it("keeps every public type alias the three slices advertise", () => {
    const aliases: Record<string, RegExp> = {
      "src/features/background-remover/index.ts":
        /export type \{ BeforeAfterSliderViewModel as ImageComparisonSliderState \} from "\.\.\/\.\.\/shared\/hooks\/useBeforeAfterSlider\.js";/,
      "src/features/face-blur/index.ts":
        /export type \{ BeforeAfterSliderViewModel \} from "\.\.\/\.\.\/shared\/hooks\/useBeforeAfterSlider\.js";/,
      "src/features/lowres-generator/index.ts":
        /export type \{ BeforeAfterSliderViewModel \} from "\.\.\/\.\.\/shared\/hooks\/useBeforeAfterSlider\.js";/,
    };
    for (const [file, pattern] of Object.entries(aliases)) {
      expect(TEXTS.get(file), `${file} re-exports the slider view-model type`).toMatch(
        pattern,
      );
    }
  });

  it("ships six frozen pre-merge fixtures", () => {
    const dir = join(ROOT, "tests", "unit", "fixtures", "slider-pre-merge");
    const files = readdirSync(dir)
      .filter((f) => f.endsWith(".ts"))
      .sort();
    expect(files).toEqual([
      "p0BackgroundRemover.ts",
      "p0FaceBlur.ts",
      "p0ImageUpscaler.ts",
      "p0LineArt.ts",
      "p0LowresGenerator.ts",
      "p0Pixel.ts",
    ]);
  });
});

/* ------------------------------------------------------ differential replay */

type FakeElement = {
  getBoundingClientRect: () => { left: number; width: number } | null;
  setPointerCapture: (id: number) => void;
  releasePointerCapture: (id: number) => void;
  calls: string[];
  pointerId?: number;
};

/**
 * Elements are numbered in creation order per replay, so the trace records a
 * capture call made on a press-target that is not the container too.
 */
let registry: FakeElement[] = [];

function makeElement(
  rect: { left: number; width: number } | null,
  opts: { withCapture?: boolean } = {},
): FakeElement {
  const withCapture = opts.withCapture !== false;
  const el: FakeElement = {
    getBoundingClientRect: () => rect,
    calls: [],
    setPointerCapture: (id) => el.calls.push(`capture:${id}`),
    releasePointerCapture: (id) => el.calls.push(`release:${id}`),
  };
  if (!withCapture) {
    delete (el as Partial<FakeElement>).setPointerCapture;
    delete (el as Partial<FakeElement>).releasePointerCapture;
  }
  registry.push(el);
  return el;
}

/** The React event object as the hook's handlers actually see it. */
function makeEvent(el: FakeElement | null, clientX: number, pointerId = 7): unknown {
  return { clientX, pointerId, currentTarget: el };
}

type Step = (vm: SliderViewModel, el: () => FakeElement) => void;

type Scenario = {
  name: string;
  /** `false` marks the two calls React can never make — see the note below. */
  reachable: boolean;
  run: Step;
};

const SCENARIOS: Scenario[] = [
  {
    name: "press at the left edge reads 0",
    reachable: true,
    run: (vm, el) => vm.sliderHandlers.onPointerDown(makeEvent(el(), 100)),
  },
  {
    name: "press at the midpoint reads 50",
    reachable: true,
    run: (vm, el) => vm.sliderHandlers.onPointerDown(makeEvent(el(), 300)),
  },
  {
    name: "press at the right edge reads 100",
    reachable: true,
    run: (vm, el) => vm.sliderHandlers.onPointerDown(makeEvent(el(), 500)),
  },
  {
    name: "press left of the container clamps to 0",
    reachable: true,
    run: (vm, el) => vm.sliderHandlers.onPointerDown(makeEvent(el(), -100)),
  },
  {
    name: "press right of the container clamps to 100",
    reachable: true,
    run: (vm, el) => vm.sliderHandlers.onPointerDown(makeEvent(el(), 900)),
  },
  {
    name: "a fractional position is not rounded",
    reachable: true,
    run: (vm, el) => vm.sliderHandlers.onPointerDown(makeEvent(el(), 150)),
  },
  {
    name: "a missing container writes nothing but still captures the pointer",
    reachable: true,
    run: (vm) => {
      vm.containerRef.current = null;
      vm.sliderHandlers.onPointerDown(makeEvent(makeElement({ left: 0, width: 100 }), 300));
    },
  },
  {
    name: "a zero-width container writes nothing",
    reachable: true,
    run: (vm) => {
      vm.containerRef.current = makeElement({ left: 100, width: 0 });
      vm.sliderHandlers.onPointerDown(
        makeEvent(vm.containerRef.current as FakeElement, 300),
      );
    },
  },
  {
    name: "moving before pressing is ignored",
    reachable: true,
    run: (vm, el) => vm.sliderHandlers.onPointerMove(makeEvent(el(), 400)),
  },
  {
    name: "press, drag, release, then move writes nothing more",
    reachable: true,
    run: (vm, el) => {
      const h = vm.sliderHandlers;
      h.onPointerDown(makeEvent(el(), 100));
      h.onPointerMove(makeEvent(el(), 300));
      h.onPointerMove(makeEvent(el(), 500));
      h.onPointerUp(makeEvent(el(), 500));
      h.onPointerMove(makeEvent(el(), 200));
    },
  },
  {
    name: "a cancelled drag also ends it",
    reachable: true,
    run: (vm, el) => {
      const h = vm.sliderHandlers;
      h.onPointerDown(makeEvent(el(), 100));
      h.onPointerMove(makeEvent(el(), 400));
      h.onPointerCancel(makeEvent(el(), 400));
      h.onPointerMove(makeEvent(el(), 200));
    },
  },
  {
    name: "an element with no setPointerCapture method does not throw",
    reachable: true,
    run: (vm) => {
      const bare = makeElement({ left: 100, width: 400 }, { withCapture: false });
      vm.sliderHandlers.onPointerDown(makeEvent(bare, 300));
      vm.sliderHandlers.onPointerUp(makeEvent(bare, 300));
    },
  },
  {
    name: "pointerup dispatched with no event object",
    reachable: false,
    run: (vm) => vm.sliderHandlers.onPointerUp(),
  },
  {
    name: "pointerup whose currentTarget is null",
    reachable: false,
    run: (vm) =>
      vm.sliderHandlers.onPointerUp({ pointerId: 7, currentTarget: null }),
  },
];

type HookModule = (initialPosition?: number) => SliderViewModel;

const IMPLEMENTATIONS: { label: string; load: () => Promise<unknown> }[] = [
  { label: "shared", load: () => import("../../src/shared/hooks/useBeforeAfterSlider.js") },
  { label: "p0 background-remover", load: () => import("./fixtures/slider-pre-merge/p0BackgroundRemover.ts") },
  { label: "p0 face-blur", load: () => import("./fixtures/slider-pre-merge/p0FaceBlur.ts") },
  { label: "p0 image-upscaler", load: () => import("./fixtures/slider-pre-merge/p0ImageUpscaler.ts") },
  { label: "p0 lowres-generator", load: () => import("./fixtures/slider-pre-merge/p0LowresGenerator.ts") },
  { label: "p0 image-to-line-art", load: () => import("./fixtures/slider-pre-merge/p0LineArt.ts") },
  { label: "p0 image-to-pixel", load: () => import("./fixtures/slider-pre-merge/p0Pixel.ts") },
];

/**
 * One run: fresh view-model, container present at left 100 / width 400, and the
 * trace of every write and every capture call. A throw is part of the trace,
 * because three of the six originals threw where the other three no-opped.
 */
async function replay(hook: HookModule, scenario: Scenario): Promise<string> {
  sink.writes = [];
  registry = [];
  const vm = hook(50) as SliderViewModel;
  vm.containerRef.current = makeElement({ left: 100, width: 400 });
  let outcome = "ok";
  try {
    scenario.run(vm, () => vm.containerRef.current as FakeElement);
  } catch (error) {
    outcome = `THROW:${error instanceof Error ? error.constructor.name : "unknown"}`;
  }
  const captures = registry.flatMap((el) => el.calls).join(",");
  return `writes=[${sink.writes.join(",")}] captures{${captures}} ${outcome}`;
}

const traces: Record<string, Record<string, string>> = {};
const hooks: Record<string, HookModule> = {};

// `noUncheckedIndexedAccess` makes a missing label look like a valid
// `undefined` assertion; these accessors fail loudly instead of comparing
// against undefined, so a broken trace-capture run cannot pass quietly.
function hookOf(label: string): HookModule {
  const hook = hooks[label];
  if (!hook) throw new Error(`no hook loaded for "${label}"`);
  return hook;
}

function traceOf(label: string, scenario: string): string {
  const trace = traces[label]?.[scenario];
  if (trace === undefined) {
    throw new Error(`no trace recorded for "${label}" at "${scenario}"`);
  }
  return trace;
}

describe("B5 differential replay against the six pre-merge originals", () => {
  it("loads all seven implementations", async () => {
    for (const impl of IMPLEMENTATIONS) {
      const mod = (await impl.load()) as { default: HookModule };
      hooks[impl.label] = mod.default;
      expect(typeof mod.default, `${impl.label} default-exports a hook`).toBe(
        "function",
      );
    }
    expect(Object.keys(hooks)).toHaveLength(7);
  });

  for (const impl of IMPLEMENTATIONS) {
    it(`records ${impl.label} traces`, async () => {
      const hook = hookOf(impl.label);
      const rows: Record<string, string> = {};
      for (const scenario of SCENARIOS) {
        rows[scenario.name] = await replay(hook, scenario);
      }
      traces[impl.label] = rows;
    });
  }

  it("the shared hook agrees with every original on all twelve reachable calls", () => {
    const reachable = SCENARIOS.filter((s) => s.reachable);
    expect(reachable).toHaveLength(12);
    for (const scenario of reachable) {
      const shared = traceOf("shared", scenario.name);
      for (const impl of IMPLEMENTATIONS) {
        if (impl.label === "shared") continue;
        expect(
          traceOf(impl.label, scenario.name),
          `${impl.label} diverged at "${scenario.name}"`,
        ).toBe(shared);
      }
    }
  });

  it("pins the one divergence: three originals threw on a nullish pointerup", () => {
    const nullish = SCENARIOS.filter((s) => !s.reachable);
    expect(nullish.map((s) => s.name)).toEqual([
      "pointerup dispatched with no event object",
      "pointerup whose currentTarget is null",
    ]);

    const throwing = ["p0 lowres-generator", "p0 image-to-line-art", "p0 image-to-pixel"];
    const nooping = ["p0 background-remover", "p0 face-blur", "p0 image-upscaler"];

    for (const scenario of nullish) {
      for (const label of throwing) {
        expect(traceOf(label, scenario.name), `${label} at "${scenario.name}"`).toContain(
          "THROW:TypeError",
        );
      }
      for (const label of nooping) {
        expect(
          traceOf(label, scenario.name),
          `${label} at "${scenario.name}"`,
        ).not.toContain("THROW");
      }
      expect(
        traceOf("shared", scenario.name),
        "shared follows the no-op shape",
      ).not.toContain("THROW");
    }
  });

  it("the agreed traces are the right numbers, not merely agreed", () => {
    // container left 100 / width 400 → (clientX − 100) / 400 × 100
    const press = (expected: string): string =>
      `writes=[${expected}] captures{capture:7} ok`;

    expect(traceOf("shared", "press at the left edge reads 0")).toBe(press("0"));
    expect(traceOf("shared", "press at the midpoint reads 50")).toBe(press("50"));
    expect(traceOf("shared", "press at the right edge reads 100")).toBe(press("100"));
    expect(traceOf("shared", "press left of the container clamps to 0")).toBe(
      press("0"),
    );
    expect(traceOf("shared", "press right of the container clamps to 100")).toBe(
      press("100"),
    );
    expect(traceOf("shared", "a fractional position is not rounded")).toBe(
      press("12.5"),
    );
    expect(traceOf("shared", "moving before pressing is ignored")).toBe(
      "writes=[] captures{} ok",
    );
    expect(traceOf("shared", "a zero-width container writes nothing")).toBe(
      press(""),
    );
    expect(
      traceOf("shared", "a missing container writes nothing but still captures the pointer"),
    ).toBe(press(""));
    expect(
      traceOf("shared", "an element with no setPointerCapture method does not throw"),
    ).toBe("writes=[50] captures{} ok");
    expect(
      traceOf("shared", "press, drag, release, then move writes nothing more"),
    ).toBe("writes=[0,50,100] captures{capture:7,release:7} ok");
    expect(traceOf("shared", "a cancelled drag also ends it")).toBe(
      "writes=[0,75] captures{capture:7,release:7} ok",
    );
  });

  it("keeps the initial position the call sites pass", () => {
    sink.writes = [];
    const vm = hookOf("shared")(50) as SliderViewModel;
    expect(vm.position).toBe(50);
    expect(sink.writes).toEqual([]);
  });
});
