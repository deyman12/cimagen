import { describe, expect, it } from "vitest";
import {
  refineMaskGuided,
  resizeMaskNearest,
} from "../../src/features/background-remover/lib/imageMaskUtils.js";

/**
 * QS-3 (`reports/132`, investigation 02 §D–E H1): the cutout edge is computed at
 * native ≈512 px and upscaled 4–8×. Bilinear invents a grey alpha band offset
 * from the true edge and the compositor renders it as a halo. The fix is a
 * nearest seed plus a band-limited colour-guided refinement. Both functions are
 * pure typed-array math (no canvas), so the browser leg is not needed to pin
 * their behaviour — and the vitest environment is `node`, so it could not
 * provide a canvas anyway.
 */

// RGBA photo: every pixel `colour`, 4 bytes each.
const flatPhoto = (w: number, h: number, colour: number[]): Uint8ClampedArray => {
  const photo = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i += 1) {
    photo[i * 4] = colour[0] ?? 0;
    photo[i * 4 + 1] = colour[1] ?? 0;
    photo[i * 4 + 2] = colour[2] ?? 0;
    photo[i * 4 + 3] = 255;
  }
  return photo;
};

describe("resizeMaskNearest (pure)", () => {
  it("returns the same array untouched when the size already matches", () => {
    const mask = new Uint8ClampedArray([0, 128, 255, 10]);
    expect(resizeMaskNearest(mask, 2, 2, 2, 2)).toBe(mask);
  });

  it("maps each output pixel to the source pixel it lands in", () => {
    // 2×2 source, distinct per quadrant; 4×4 target → each source pixel fills
    // a 2×2 block. Nearest must NOT blend the quadrants.
    const mask = new Uint8ClampedArray([10, 20, 30, 40]);
    const out = resizeMaskNearest(mask, 2, 2, 4, 4);
    expect(Array.from(out)).toEqual([
      10, 10, 20, 20, 10, 10, 20, 20, 30, 30, 40, 40, 30, 30, 40, 40,
    ]);
  });

  it("keeps only real source values (no invented intermediate alpha)", () => {
    const mask = new Uint8ClampedArray([0, 255, 255, 0]);
    const out = resizeMaskNearest(mask, 2, 2, 3, 3);
    const distinct = new Set(Array.from(out));
    // Bilinear would produce 85/170 here; nearest must produce only 0 or 255.
    expect([...distinct].every((v) => v === 0 || v === 255)).toBe(true);
  });

  it("scales rows and columns by their own dimension (non-square source)", () => {
    // 4×2 source, upscaled to 4×4: each source row must repeat twice. If the
    // row mapping borrowed the column dimension the blocks would land wrong.
    const mask = new Uint8ClampedArray([1, 2, 3, 4, 5, 6, 7, 8]);
    const rows = resizeMaskNearest(mask, 4, 2, 4, 4);
    expect(Array.from(rows)).toEqual([
      1, 2, 3, 4, 1, 2, 3, 4, 5, 6, 7, 8, 5, 6, 7, 8,
    ]);
    // 4×2 source, upscaled to 8×2: each source column must repeat twice.
    const cols = resizeMaskNearest(mask, 4, 2, 8, 2);
    expect(Array.from(cols)).toEqual([
      1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8,
    ]);
  });
});

describe("refineMaskGuided (pure)", () => {
  it("leaves a fully solid mask untouched (no boundary band to refine)", () => {
    const w = 8;
    const h = 6;
    const seed = new Uint8ClampedArray(w * h).fill(255);
    const out = refineMaskGuided(seed, flatPhoto(w, h, [9, 9, 9]), w, h);
    expect(Array.from(out)).toEqual(Array.from(seed));
  });

  it("aligns the alpha transition to the photographed colour edge", () => {
    const w = 7;
    const h = 3;
    // Seed says foreground through column 3, background from column 4, with a
    // single soft marker at column 3.
    const seed = new Uint8ClampedArray(w * h);
    for (let y = 0; y < h; y += 1) {
      for (let x = 0; x < w; x += 1) {
        seed[y * w + x] = x <= 2 ? 255 : x === 3 ? 128 : 0;
      }
    }
    // The true colour edge is between columns 3 and 4 (red | green).
    const photo = new Uint8ClampedArray(w * h * 4);
    for (let i = 0; i < w * h; i += 1) {
      const x = i % w;
      const red = x <= 3;
      photo[i * 4] = red ? 255 : 0;
      photo[i * 4 + 1] = red ? 0 : 255;
      photo[i * 4 + 2] = 0;
      photo[i * 4 + 3] = 255;
    }

    const guided = refineMaskGuided(seed, photo, w, h, {
      radius: 2,
      sigmaRange: 40,
      passes: 2,
    });
    // A colour-blind box average (huge sigma) for contrast.
    const box = refineMaskGuided(seed, photo, w, h, {
      radius: 2,
      sigmaRange: 1000,
      passes: 2,
    });

    const mid = 1 * w; // middle row
    // On the red (foreground) side of the colour edge, guided keeps the pixel
    // opaque; the box average leaks the green-side zeros across it.
    expect(guided[mid + 3]).toBeGreaterThan(180);
    expect(guided[mid + 3]).toBeGreaterThan(box[mid + 3] ?? 0);
    // On the green (background) side, guided keeps the pixel transparent; the
    // box average smears foreground opacity into it.
    expect(guided[mid + 4]).toBeLessThan(40);
    expect(guided[mid + 4]).toBeLessThan(box[mid + 4] ?? 0);
  });

  it("collapses to a plain spatial average on a uniform-colour photo", () => {
    const w = 5;
    const h = 5;
    const seed = new Uint8ClampedArray(w * h);
    seed[2 * w + 2] = 200; // one intermediate pixel → a small active band
    const photo = flatPhoto(w, h, [10, 10, 10]);
    const out = refineMaskGuided(seed, photo, w, h, { radius: 1, sigmaRange: 40, passes: 1 });
    // Uniform colour → every weight is 1 → the centre is the 3×3 mean of the
    // seed window, which is just 200/9.
    expect(out[2 * w + 2]).toBeCloseTo(200 / 9, 0);
  });

  it("returns a clamped array of the same length and never NaN", () => {
    const w = 9;
    const h = 7;
    const seed = new Uint8ClampedArray(w * h);
    for (let i = 0; i < seed.length; i += 1) seed[i] = i % 2 ? 255 : 0;
    const photo = flatPhoto(w, h, [123, 45, 67]);
    const out = refineMaskGuided(seed, photo, w, h);
    expect(out.length).toBe(w * h);
    for (const value of out) {
      expect(Number.isNaN(value)).toBe(false);
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThanOrEqual(255);
    }
  });
});
