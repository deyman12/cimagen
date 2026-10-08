import { describe, expect, it } from "vitest";
import {
  mapTileDetection,
  mergeFaceDetections,
  planTiles,
  type FaceDetection,
} from "../../src/features/face-blur/lib/faceBlurHelpers.js";
import {
  FACE_BLUR_MODELS,
  getEnabledFaceBlurModels,
  getFaceBlurModelById,
} from "../../src/features/face-blur/lib/modelRegistry.js";

// QS-1 replaced the multi-scale tiers with a tile scan. The detector itself is
// browser-only, so what these pin is the geometry the scan can get wrong on
// its own: which pixels get looked at, and where a found face ends up in the
// frame. A wrong back-map puts a blur over the wrong part of the photo, which
// is worse than missing it.
const box = (over: Partial<FaceDetection> = {}): FaceDetection => ({
  id: "b",
  x: 0.25,
  y: 0.25,
  width: 0.2,
  height: 0.3,
  score: 0.5,
  ...over,
});

describe("tile plan (QS-1)", () => {
  it("runs the whole frame when there is no grid", () => {
    expect(planTiles(1100, 733, 1)).toEqual([
      { x: 0, y: 0, width: 1100, height: 733 },
    ]);
    expect(planTiles(1100, 733, 0)).toHaveLength(1);
  });

  it("cuts the measured grids into the measured tile counts", () => {
    // The tier cost claims rest on how many passes they run, so a silent
    // change here changes the advertised timing.
    expect(planTiles(1100, 724, 2, 0)).toHaveLength(4);
    expect(planTiles(1100, 724, 4, 0)).toHaveLength(16);
    expect(planTiles(1100, 724, 4, 0.25)).toHaveLength(25);
  });

  it("shifts a far-edge tile flush instead of scanning it twice", () => {
    // 4×4 at 25% overlap on this board wants a start at 824 and the flush
    // position 825 — one pixel apart. Keeping both scans the same face twice.
    const tiles = planTiles(1100, 724, 4, 0.25);
    const xs = new Set(tiles.map((t) => t.x));
    expect(xs.has(824)).toBe(false);
    expect(xs.has(825)).toBe(true);
    expect(Math.max(...tiles.map((t) => t.x + t.width))).toBe(1100);
  });

  it("keeps every tile inside the board", () => {
    const boards: Array<[number, number, number, number]> = [
      [1100, 724, 4, 0],
      [831, 1100, 3, 0.25],
      [1100, 823, 5, 0.5],
      [37, 21, 4, 0.25],
    ];
    for (const [w, h, grid, overlap] of boards) {
      for (const tile of planTiles(w, h, grid, overlap)) {
        expect(tile.x).toBeGreaterThanOrEqual(0);
        expect(tile.y).toBeGreaterThanOrEqual(0);
        expect(tile.x + tile.width).toBeLessThanOrEqual(w);
        expect(tile.y + tile.height).toBeLessThanOrEqual(h);
      }
    }
  });

  it("leaves no unscanned strip at the far edge", () => {
    // Flush-far-edge starts are what stop a grid from skipping the last band
    // of pixels, which would be a silent recall hole in exactly the corner a
    // group photo puts people in.
    const boards: Array<[number, number, number, number]> = [
      [1100, 724, 4, 0],
      [1000, 1000, 3, 0.25],
      [1100, 640, 6, 0.4],
    ];
    for (const [w, h, grid, overlap] of boards) {
      const tiles = planTiles(w, h, grid, overlap);
      expect(Math.max(...tiles.map((t) => t.x + t.width))).toBe(w);
      expect(Math.max(...tiles.map((t) => t.y + t.height))).toBe(h);
      expect(Math.min(...tiles.map((t) => t.x))).toBe(0);
      expect(Math.min(...tiles.map((t) => t.y))).toBe(0);
    }
  });

  it("never plans a sliver too thin to hold a face", () => {
    for (const tile of planTiles(1100, 724, 9, 0.5)) {
      expect(tile.width).toBeGreaterThanOrEqual(16);
      expect(tile.height).toBeGreaterThanOrEqual(16);
    }
  });
});

describe("tile back-map (QS-1)", () => {
  it("re-expresses a tile-local box in frame coordinates", () => {
    const tile = { x: 550, y: 362, width: 550, height: 362 };
    const mapped = mapTileDetection(box(), tile, 1100, 724);
    // x 0.25 of a 550-wide tile starting at 550 px is 550 + 137.5 px of 1100.
    expect(mapped.x).toBeCloseTo((550 + 0.25 * 550) / 1100, 10);
    expect(mapped.y).toBeCloseTo((362 + 0.25 * 362) / 724, 10);
    expect(mapped.width).toBeCloseTo((0.2 * 550) / 1100, 10);
    expect(mapped.height).toBeCloseTo((0.3 * 362) / 724, 10);
  });

  it("moves a box out of the tile it came from, never leaving it tile-local", () => {
    // The bug this pins: forgetting the offset reports every tile's finds in
    // the top-left quarter of the photo.
    const farCorner = mapTileDetection(
      box({ x: 0, y: 0 }),
      { x: 825, y: 543, width: 275, height: 181 },
      1100,
      724,
    );
    expect(farCorner.x).toBeCloseTo(0.75, 10);
    expect(farCorner.y).toBeCloseTo(0.75, 10);
  });

  it("keeps a mapped box inside the frame for every tile and every box", () => {
    for (const tile of planTiles(1100, 724, 4, 0.25)) {
      for (const local of [
        box({ x: 0, y: 0, width: 1, height: 1 }),
        box({ x: 0.9, y: 0.9, width: 0.1, height: 0.1 }),
      ]) {
        const mapped = mapTileDetection(local, tile, 1100, 724);
        expect(mapped.x).toBeGreaterThanOrEqual(0);
        expect(mapped.y).toBeGreaterThanOrEqual(0);
        expect(mapped.x + mapped.width).toBeLessThanOrEqual(1 + 1e-9);
        expect(mapped.y + mapped.height).toBeLessThanOrEqual(1 + 1e-9);
      }
    }
  });

  it("is the identity for the whole-frame tile", () => {
    const [frame] = planTiles(1100, 724, 1);
    const original = box();
    // NOTE: frame is present — planTiles always returns at least one tile.
    expect(mapTileDetection(original, frame!, 1100, 724)).toEqual(original);
  });
});

describe("frame + tile union (QS-1)", () => {
  it("keeps the whole-frame score when a tile re-finds the same face", () => {
    // 3_faces measured 0.914 whole-frame against 0.528 best-of-16-tiles for the
    // same face. Discarding the frame pass would drop a face the user can see
    // clearly below a stricter cut-off, so the merge must take the maximum and
    // keep the higher-scoring box's own geometry.
    const merged = mergeFaceDetections([
      box({ id: "tile", score: 0.53, width: 0.18, height: 0.28 }),
      box({ id: "frame", score: 0.91 }),
    ]);
    expect(merged).toHaveLength(1);
    expect(merged[0]!.score).toBeCloseTo(0.91, 10);
    expect(merged[0]!.id).toBe("frame");
    expect(merged[0]!.width).toBe(0.2);
  });

  it("keeps two faces the tiles disagree about instead of collapsing them", () => {
    const merged = mergeFaceDetections([
      box({ id: "a", x: 0.05, y: 0.05, score: 0.8 }),
      box({ id: "b", x: 0.65, y: 0.05, score: 0.7 }),
    ]);
    expect(merged).toHaveLength(2);
  });
});

// The tier copy is a promise about passes the user pays for. Deriving it from
// the registry — instead of curating a second list of strings — is what stops
// "sixteen tiles" surviving a change of the grid to 3×3.
describe("tier copy matches the tile plan (QS-1 / QS-2)", () => {
  it("names the grid the registry actually runs", () => {
    for (const model of getEnabledFaceBlurModels()) {
      const advertised = model.note.match(/(\d+)×(\d+) tile scan/);
      if (model.tileGrid <= 1) {
        expect(advertised).toBeNull();
        continue;
      }
      expect(advertised, `${model.id} promises a grid`).not.toBeNull();
      expect(Number(advertised![1])).toBe(model.tileGrid);
      expect(Number(advertised![2])).toBe(model.tileGrid);
    }
  });

  it("promises the overlap the plan uses", () => {
    const heavy = getFaceBlurModelById("hybrid-face-scan");
    expect(heavy?.tileOverlap).toBe(0.25);
    expect(heavy?.note).toContain("25% overlap");
    for (const model of getEnabledFaceBlurModels()) {
      if (model.id === "hybrid-face-scan") continue;
      expect(model.tileOverlap, `${model.id} runs a plain grid`).toBe(0);
    }
  });

  it("retires the multi-scale strategy that measured as a no-op", () => {
    // Investigation 01 §D–E E1: scales 1.18–1.72 reproduced the scale-1 set at
    // IoU 0.92–0.99. Nothing may re-introduce a scale ladder.
    expect(FACE_BLUR_MODELS.some((m) => m.strategy === "mediapipe-tiled")).toBe(true);
    for (const model of FACE_BLUR_MODELS) {
      expect(model.strategy).not.toBe("mediapipe-multiscale");
      expect(model).not.toHaveProperty("detectionScales");
    }
  });

  it("keeps the caps above the counts the tiers actually report", () => {
    // A cap below the measured yield silently deletes faces from a group photo
    // (14_faces: Quality emits 14, Heavy 17 at the 0.35 default).
    const measured: Record<string, number> = {
      "mediapipe-blazeface": 5,
      "mediapipe-tiled": 14,
      "hybrid-face-scan": 17,
    };
    for (const [id, faces] of Object.entries(measured)) {
      const model = getFaceBlurModelById(id);
      expect(model, id).not.toBeNull();
      expect(model!.maxDetectedFaces, `${id} must not truncate`).toBeGreaterThan(faces);
    }
  });
});
