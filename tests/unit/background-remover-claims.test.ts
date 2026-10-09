import { describe, expect, it } from "vitest";
import {
  BACKGROUND_REMOVAL_MODELS,
  getDefaultBackgroundRemovalModel,
  getModelsForTier,
} from "../../src/features/background-remover/lib/modelRegistry.js";
import { BACKGROUND_REMOVAL_TIERS } from "../../src/features/background-remover/lib/backgroundRemovalConstants.js";
import { consumesEdgeTolerance } from "../../src/features/background-remover/lib/removalPipeline.js";

/**
 * QB-2/QB-3 (`audits/investigation/02-background-remover.md` §H3–H6, measured
 * again in `reports/127`): what the background-remover panel is allowed to
 * promise, and which control is allowed to appear.
 *
 * Both halves failed as *copy* before they failed as behaviour. The registry
 * sold a person-shaped 21-class DeepLabV3 model as good for "products", sold
 * "Cleaner edges" and "Highest local quality" for the two refine tiers that
 * measurably only widen the translucent band, and showed an Edge Tolerance
 * slider on the one pipeline that never reads the value. A reader with the
 * measurements could check the sentences; the next reader will not have them,
 * so the ledger here is the part that is provable from the data alone.
 */

/** Promises the measurements refused. Each is checked case-insensitively. */
const REFUSED_CLAIMS = [
  // §H6: Pascal VOC's 21 classes do not include general merchandise.
  "products",
  // §H4 + `reports/127`: refinement spread the base mask instead of cleaning it
  // (close-up opaque 60.8% → 22.6%; full-body background kept 92.4% translucent).
  "cleaner edges",
  "highest local quality",
  "best quality",
  "stronger extraction",
];

function claimSites(entry: {
  estimatedQuality: string;
  recommendedFor: string;
  note?: string;
}): string[] {
  return [entry.estimatedQuality, entry.recommendedFor, entry.note ?? ""];
}

describe("background-remover registry claims", () => {
  it("refuses the promises the measurements contradicted", () => {
    const offenders: string[] = [];

    for (const model of BACKGROUND_REMOVAL_MODELS) {
      for (const text of claimSites(model)) {
        const lower = text.toLowerCase();
        for (const claim of REFUSED_CLAIMS) {
          if (lower.includes(claim)) {
            offenders.push(`${model.id}: "${claim}" in ${JSON.stringify(text)}`);
          }
        }
      }
    }

    for (const tier of BACKGROUND_REMOVAL_TIERS) {
      const lower = tier.description.toLowerCase();
      for (const claim of REFUSED_CLAIMS) {
        if (lower.includes(claim)) {
          offenders.push(
            `tier ${tier.id}: "${claim}" in ${JSON.stringify(tier.description)}`,
          );
        }
      }
    }

    expect(offenders).toEqual([]);
  });

  it("still tells the user what the honest sentences cost", () => {
    // The refusal above is only half a guard: an edit that deleted the
    // descriptions to get green would pass it. These are the two load-bearing
    // disclosures — the model's class limit and the refine tiers' direction.
    const balanced = getModelsForTier("balanced")[0]!;
    expect(balanced.recommendedFor).toMatch(/21 Pascal VOC classes/);
    // Q5-6 (`reports/140`): the failure the owner hit on a fine-feathered
    // subject was resolution, not class coverage — the raw mask already drops
    // thin structures. The copy must say so, and this pins it so a later edit
    // cannot quietly delete the only disclosure of the measured limit.
    expect(balanced.recommendedFor).toMatch(/thin structures/i);
    expect(balanced.recommendedFor).toMatch(/firm silhouette|not a fine matte/i);

    const quality = getModelsForTier("quality")[0]!;
    expect(quality.recommendedFor).toMatch(/cannot restore a subject/);
  });

  it("keeps the no-ML worker as the runtime floor", () => {
    // `resolveRuntime` falls back to this entry when a MediaPipe delegate
    // cannot start, and `resolveModel` when an unknown id arrives. It must stay
    // the worker-only heuristic even if the UI default moves to a model tier:
    // the floor has to be reachable with no asset fetch at all.
    const floor = getDefaultBackgroundRemovalModel()!;
    expect(floor.id).toBe("quickmatte-worker");
    expect(floor.pipeline).toBe("worker-only");
    expect(floor.localAssetPath).toBeNull();
  });
});

describe("edge tolerance visibility (QB-2)", () => {
  it("is refused by exactly the pipeline with no colour-distance term", () => {
    const reads = BACKGROUND_REMOVAL_MODELS.map(
      (model) => `${model.pipeline}=${consumesEdgeTolerance(model)}`,
    );
    expect(reads).toEqual([
      "worker-only=true",
      "deeplab-single=false",
      "deeplab-refine=true",
      "deeplab-hq=true",
    ]);
  });
});
