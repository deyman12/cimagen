import { join } from "node:path";

import { createElement, type FunctionComponent } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

/**
 * Roadmap 05, Q5-4: the shared range control can optionally expose −/+ buttons
 * that step the value by exactly the configured increment. Two claims, and this
 * suite owns the half the browser cannot cheaply pin:
 *
 * 1. THE GRID. A press must land on the declared step lattice, not on a float
 *    artefact — `0.2 + 0.05` is `0.25000000000000006`, and a slider that reports
 *    that number leaks the noise straight into the readout. `stepSliderValue` is
 *    exported pure precisely so this is checked without a DOM.
 * 2. THE OPT-IN. `stepControls` defaults off, so a control that does not ask for
 *    it renders byte-identically to the fourteen frozen originals — the buttons
 *    are an addition to the touch-tight sliders, never a rebuild of all of them.
 *
 * A real click moving a real value is proven in the browser suite
 * (`tests/tools/face-blur.spec.ts`).
 */

const ROOT = join(__dirname, "..", "..");
const SHARED_PATH = join(ROOT, "src", "shared", "ui", "RangeField.tsx").replace(
  /\\/g,
  "/",
);

type StepFn = (
  value: number,
  min: number,
  max: number,
  step: number,
  direction: -1 | 1,
) => number;

const load = async (): Promise<{
  stepSliderValue: StepFn;
  RangeField: FunctionComponent<Record<string, unknown>>;
}> => {
  const mod = await import(SHARED_PATH);
  return {
    stepSliderValue: mod.stepSliderValue as StepFn,
    RangeField: mod.default as FunctionComponent<Record<string, unknown>>,
  };
};

/** React renders a disabled boolean attribute as `disabled=""` in SSR markup. */
const isDisabled = (buttonMarkup: string): boolean =>
  /disabled=""/.test(buttonMarkup);

const buttonFor = (markup: string, name: string): string => {
  const start = markup.indexOf(`aria-label="${name}"`);
  if (start === -1) return "";
  // Slice from the enclosing <button …> tag: back to its '<', forward to '>'.
  const open = markup.lastIndexOf("<button", start);
  const close = markup.indexOf(">", start);
  return markup.slice(open, close + 1);
};

describe("RangeField — step controls: the grid", () => {
  it("moves an integer slider by exactly one step", async () => {
    const { stepSliderValue } = await load();
    expect(stepSliderValue(4, 4, 36, 1, 1)).toBe(5);
    expect(stepSliderValue(20, 4, 36, 1, -1)).toBe(19);
  });

  it("keeps a fractional slider on its lattice instead of leaking float noise", async () => {
    const { stepSliderValue } = await load();
    // 0.2 + 0.05 === 0.25000000000000006 in the naive arithmetic.
    expect(stepSliderValue(0.2, 0.2, 0.8, 0.05, 1)).toBe(0.25);
    expect(stepSliderValue(0.35, 0.2, 0.8, 0.05, 1)).toBe(0.4);
    expect(stepSliderValue(0.4, 0.2, 0.8, 0.05, -1)).toBe(0.35);
  });

  it("clamps at both bounds and never steps past them", async () => {
    const { stepSliderValue } = await load();
    expect(stepSliderValue(0.2, 0.2, 0.8, 0.05, -1)).toBe(0.2);
    expect(stepSliderValue(0.8, 0.2, 0.8, 0.05, 1)).toBe(0.8);
    expect(stepSliderValue(4, 4, 36, 1, -1)).toBe(4);
    expect(stepSliderValue(36, 4, 36, 1, 1)).toBe(36);
  });

  it("snaps back onto the grid from a value already off a step point", async () => {
    const { stepSliderValue } = await load();
    // Position-style ranges hand back a default inside the range but not on a
    // step point; a press re-derives from min, so it lands on 0.51 not 0.5104.
    expect(stepSliderValue(0.5004, 0, 1, 0.01, 1)).toBe(0.51);
  });
});

describe("RangeField — step controls: the opt-in markup", () => {
  it("renders no buttons unless asked (byte-identical default)", async () => {
    const { RangeField } = await load();
    const plain = renderToStaticMarkup(
      createElement(RangeField, {
        label: "Blur Strength",
        value: 20,
        min: 4,
        max: 36,
        step: 1,
        onChange: () => undefined,
      }),
    );
    expect(plain).not.toContain("<button");
    expect(plain).toContain('class="w-full h-6"');
  });

  it("flanks the track with a named decrease/increase pair and flexes it", async () => {
    const { RangeField } = await load();
    const markup = renderToStaticMarkup(
      createElement(RangeField, {
        label: "Blur Strength",
        value: 20,
        min: 4,
        max: 36,
        step: 1,
        stepControls: true,
        onChange: () => undefined,
      }),
    );

    expect(markup).toContain('aria-label="Decrease Blur Strength"');
    expect(markup).toContain('aria-label="Increase Blur Strength"');
    expect(markup).toContain('class="flex-1 min-w-0 h-6"');
    expect(markup.match(/<button/g)?.length).toBe(2);
    // Neither bound is reached at the mid value, so both stay enabled.
    expect(isDisabled(buttonFor(markup, "Decrease Blur Strength"))).toBe(false);
    expect(isDisabled(buttonFor(markup, "Increase Blur Strength"))).toBe(false);
  });

  it("disables only the button at the bound it would step past", async () => {
    const { RangeField } = await load();
    const draw = (value: number): string =>
      renderToStaticMarkup(
        createElement(RangeField, {
          label: "Face Padding",
          value,
          min: 0,
          max: 0.6,
          step: 0.05,
          stepControls: true,
          onChange: () => undefined,
        }),
      );

    const atMin = draw(0);
    expect(isDisabled(buttonFor(atMin, "Decrease Face Padding"))).toBe(true);
    expect(isDisabled(buttonFor(atMin, "Increase Face Padding"))).toBe(false);

    const atMax = draw(0.6);
    expect(isDisabled(buttonFor(atMax, "Decrease Face Padding"))).toBe(false);
    expect(isDisabled(buttonFor(atMax, "Increase Face Padding"))).toBe(true);
  });

  it("names a non-string label with the bare verb rather than an object dump", async () => {
    const { RangeField } = await load();
    const markup = renderToStaticMarkup(
      createElement(RangeField, {
        label: createElement("strong", null, "Scale"),
        value: 5,
        min: 0,
        max: 10,
        step: 1,
        stepControls: true,
        onChange: () => undefined,
      }),
    );
    expect(markup).toContain('aria-label="Decrease"');
    expect(markup).toContain('aria-label="Increase"');
    expect(markup).not.toContain("[object Object]");
  });
});
