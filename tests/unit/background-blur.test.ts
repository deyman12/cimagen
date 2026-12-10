// Unit layer for the background blur's pure planning: the strength
// percentage mapped to a resample divisor, the intermediate pass size,
// and the dim alpha. Segmentation and the composite are covered by the
// browser suite.
import { describe, expect, it } from "vitest";

import {
  BLUR_DIVISOR_MAX,
  BLUR_DIVISOR_MIN,
  DEFAULT_BACKGROUND_BLUR_SETTINGS,
  blurDivisor,
  blurPassSize,
  dimAlpha,
} from "../../src/features/background-blur/lib/backgroundBlur.js";

describe("blurDivisor", () => {
  it("maps the percentage ends onto the divisor range", () => {
    expect(blurDivisor(0)).toBe(BLUR_DIVISOR_MIN);
    expect(blurDivisor(100)).toBe(BLUR_DIVISOR_MAX);
  });

  it("grows monotonically with the strength", () => {
    expect(blurDivisor(25)).toBeLessThan(blurDivisor(50));
    expect(blurDivisor(50)).toBeLessThan(blurDivisor(75));
  });

  it("clamps out-of-range percentages", () => {
    expect(blurDivisor(-20)).toBe(BLUR_DIVISOR_MIN);
    expect(blurDivisor(140)).toBe(BLUR_DIVISOR_MAX);
  });
});

describe("blurPassSize", () => {
  it("shrinks both axes by the divisor, rounded", () => {
    expect(blurPassSize(800, 600, 8)).toEqual({ width: 100, height: 75 });
    expect(blurPassSize(802, 601, 8)).toEqual({ width: 100, height: 75 });
  });

  it("never collapses an axis to zero", () => {
    expect(blurPassSize(10, 6, 42)).toEqual({ width: 1, height: 1 });
  });
});

describe("dimAlpha", () => {
  it("is the percentage as an alpha, capped at the slider's 70", () => {
    expect(dimAlpha(0)).toBe(0);
    expect(dimAlpha(35)).toBe(0.35);
    expect(dimAlpha(70)).toBe(0.7);
    expect(dimAlpha(100)).toBe(0.7);
  });
});

describe("DEFAULT_BACKGROUND_BLUR_SETTINGS", () => {
  it("starts with a visible blur and no dim", () => {
    expect(DEFAULT_BACKGROUND_BLUR_SETTINGS.blurStrength).toBeGreaterThan(0);
    expect(DEFAULT_BACKGROUND_BLUR_SETTINGS.dim).toBe(0);
  });
});
