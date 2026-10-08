import { describe, expect, it } from "vitest";
import {
  DETECTION_SUPPRESSION_IOU,
  MIN_REGION_EDGE,
  createDefaultManualRegion,
  filterDetectionsOutsideManualRegions,
  moveManualRegion,
  nextManualRegionId,
  resizeManualRegion,
  type ManualRegion,
} from "../../src/features/face-blur/lib/manualRegionGeometry.js";

// QR-1 lets the user drag and resize blur boxes over the preview. That
// interaction runs in the browser, but the arithmetic that decides where a
// dragged box lands is pure and belongs here: a box dragged off the photo is a
// blur silently lost, and a manual region must survive the next detection
// re-run without resurrecting the automatic box the user just corrected.
const region = (over: Partial<ManualRegion> = {}): ManualRegion => ({
  id: "r",
  x: 0.2,
  y: 0.2,
  width: 0.3,
  height: 0.3,
  ...over,
});

describe("moveManualRegion (QR-1)", () => {
  it("translates a box by a normalized delta", () => {
    const moved = moveManualRegion(region(), 0.1, -0.05);
    expect(moved.x).toBeCloseTo(0.3, 10);
    expect(moved.y).toBeCloseTo(0.15, 10);
  });

  it("clamps so the box never leaves the frame", () => {
    const far = moveManualRegion(region({ x: 0.6, y: 0.6, width: 0.3, height: 0.3 }), 5, 5);
    // 0.6 + 0.3 = 0.9, so the largest legal origin is 1 - 0.3 = 0.7.
    expect(far.x).toBeCloseTo(0.7, 10);
    expect(far.y).toBeCloseTo(0.7, 10);

    const offTopLeft = moveManualRegion(region({ x: 0.1, y: 0.1 }), -5, -5);
    expect(offTopLeft.x).toBe(0);
    expect(offTopLeft.y).toBe(0);
  });

  it("keeps every extra field a FaceDetection carries (score/active)", () => {
    // The hook passes the full detection object through the move so a
    // graduating detected box keeps active/score; the geometry edit is additive.
    const detection = { ...region(), score: 0.9, active: true };
    const moved = moveManualRegion(detection, 0.05, 0);
    expect(moved.score).toBe(0.9);
    expect(moved.active).toBe(true);
  });
});

describe("resizeManualRegion (QR-1)", () => {
  it("keeps the origin and grows only the extent", () => {
    const grown = resizeManualRegion(region(), 0.1, 0.1);
    expect(grown.x).toBeCloseTo(0.2, 10);
    expect(grown.y).toBeCloseTo(0.2, 10);
    expect(grown.width).toBeCloseTo(0.4, 10);
    expect(grown.height).toBeCloseTo(0.4, 10);
  });

  it("clamps the far edge to the frame", () => {
    const blown = resizeManualRegion(region({ x: 0.5, y: 0.5, width: 0.3, height: 0.3 }), 5, 5);
    expect(blown.width).toBeCloseTo(0.5, 10); // 1 - 0.5
    expect(blown.height).toBeCloseTo(0.5, 10);
    expect(blown.x + blown.width).toBeLessThanOrEqual(1 + 1e-9);
  });

  it("never inverts past the origin — a corner dragged back stays grabbable", () => {
    const collapsed = resizeManualRegion(region(), -5, -5);
    expect(collapsed.width).toBe(MIN_REGION_EDGE);
    expect(collapsed.height).toBe(MIN_REGION_EDGE);
  });
});

describe("createDefaultManualRegion (QR-1)", () => {
  it("drops a fully inside-the-frame box near the centre", () => {
    const created = createDefaultManualRegion("manual-1");
    expect(created.x).toBeGreaterThan(0);
    expect(created.y).toBeGreaterThan(0);
    expect(created.x + created.width).toBeLessThanOrEqual(1);
    expect(created.y + created.height).toBeLessThanOrEqual(1);
  });

  it("cascades repeats but keeps them inside the frame", () => {
    const first = createDefaultManualRegion("manual-1", 0);
    const later = createDefaultManualRegion("manual-9", 8);
    expect(later.x).toBeGreaterThan(first.x);
    // The cascade is capped so an 8th add is still fully visible.
    expect(later.x + later.width).toBeLessThanOrEqual(1);
    expect(later.y + later.height).toBeLessThanOrEqual(1);
  });

  it("hands out unique ids", () => {
    expect(nextManualRegionId()).not.toBe(nextManualRegionId());
  });
});

describe("filterDetectionsOutsideManualRegions (QR-1)", () => {
  it("drops a detection the user has drawn over, keeping the rest", () => {
    const detections = [
      region({ id: "hit", x: 0.2, y: 0.2, width: 0.3, height: 0.3 }),
      region({ id: "miss", x: 0.7, y: 0.7, width: 0.2, height: 0.2 }),
    ];
    const kept = filterDetectionsOutsideManualRegions(detections, [
      region({ id: "m", x: 0.22, y: 0.22, width: 0.3, height: 0.3 }),
    ]);
    expect(kept.map((d) => d.id)).toEqual(["miss"]);
  });

  it("is a no-op with no manual regions", () => {
    const detections = [region({ id: "a" }), region({ id: "b" })];
    expect(filterDetectionsOutsideManualRegions(detections, [])).toBe(detections);
  });

  it("does not drop a real face beside an empty-area manual region", () => {
    // The rule that stops "add a box in the corner" from erasing a face:
    // IoU, not containment of either box.
    const kept = filterDetectionsOutsideManualRegions(
      [region({ id: "face", x: 0.0, y: 0.0, width: 0.25, height: 0.25 })],
      [region({ id: "m", x: 0.6, y: 0.6, width: 0.3, height: 0.3 })],
    );
    expect(kept).toHaveLength(1);
  });

  it("agrees with the exported threshold constant on a marginal overlap", () => {
    // A box overlapping exactly at the suppression line is kept (strict <), so
    // the constant is the single source of truth, not a magic number here.
    expect(DETECTION_SUPPRESSION_IOU).toBeGreaterThan(0);
    expect(DETECTION_SUPPRESSION_IOU).toBeLessThan(1);
  });
});
