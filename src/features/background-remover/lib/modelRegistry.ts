/**
 * Background-removal model registry (formerly utils/background-remover/
 * modelRegistry.js — behavior unchanged, types added).
 *
 * NOTE: entries keep their legacy field names (estimatedPerformance /
 * estimatedQuality / supportsWebGPU / supportsWasm). The drafted shared
 * `SegmentationModel` contract in src/shared/model/modelTypes.ts normalizes
 * those to performanceHint/qualityHint/backends — it is surfaced as a
 * types-only export from this slice, but the data itself is frozen until the
 * CQ-104 registry unification.
 */
import { BACKGROUND_REMOVAL_TIERS } from "./backgroundRemovalConstants.js";

export type { BackgroundRemovalTier } from "./backgroundRemovalConstants.js";

export interface BackgroundRemovalModelEntry {
  id: string;
  label: string;
  tier: string;
  runtime: string;
  source: string;
  /** null = no ML asset (heuristic worker). */
  localAssetPath: string | null;
  supportsWebGPU: boolean;
  supportsWasm: boolean;
  estimatedPerformance: string;
  estimatedQuality: string;
  offline: boolean;
  recommendedFor: string;
  enabled: boolean;
  pipeline: string;
  preferredBackends: readonly string[];
  note?: string;
  segmentationMaxDimension: number;
  warning?: string;
}

export const BACKGROUND_REMOVAL_MODELS: BackgroundRemovalModelEntry[] = [
  {
    id: "quickmatte-worker",
    label: "QuickMatte Worker",
    tier: "fast",
    runtime: "worker-js",
    source: "Local heuristic worker segmentation",
    localAssetPath: null,
    supportsWebGPU: false,
    supportsWasm: false,
    estimatedPerformance: "Very fast",
    estimatedQuality: "Basic edges",
    offline: true,
    recommendedFor:
      "Plain, uniform backgrounds — it reads colour distance, so a busy or gradient backdrop defeats it.",
    enabled: true,
    pipeline: "worker-only",
    preferredBackends: ["worker"],
    note: "Runs fully in a browser worker with no ML model initialization.",
    segmentationMaxDimension: 384,
  },
  {
    id: "mediapipe-deeplab-balanced",
    label: "DeepLab Local",
    tier: "balanced",
    runtime: "mediapipe-tflite",
    source: "Local MediaPipe DeepLabV3 asset",
    localAssetPath: "models/mediapipe/segmenter/deeplab_v3.tflite",
    supportsWebGPU: false,
    supportsWasm: true,
    estimatedPerformance: "Balanced",
    estimatedQuality: "Firm cutout, large subjects",
    offline: true,
    // QB-3 (investigation 02 §H6): DeepLabV3 is Pascal VOC — 21 classes. The
    // old copy promised "products", but general merchandise is not among them
    // and is classified as background.
    // Q5-6 (`reports/140`): measured on a fine-feathered subject, the dominant
    // failure is not class coverage but resolution — the raw foreground mask
    // already omits thin structures before any threshold or refine, and the
    // category mask does not even recognise the animal. The copy now names that
    // dropout, because it is what surprised the dogfooder, not the class list.
    recommendedFor:
      "People and everyday objects shot large, with solid edges. It cuts a firm silhouette, not a fine matte — thin structures such as feathers, hair, foliage and thin limbs, and small subjects, are dropped, because the model segments at low resolution. Its 21 Pascal VOC classes also exclude general merchandise, so a product on a table reads as background.",
    enabled: true,
    pipeline: "deeplab-single",
    preferredBackends: ["gpu", "cpu"],
    note: "Uses the bundled DeepLabV3 model with soft foreground confidence masks.",
    segmentationMaxDimension: 512,
  },
  {
    id: "deeplab-edge-refine",
    label: "DeepLab + Edge Refine",
    tier: "quality",
    runtime: "mediapipe-tflite + worker-js",
    source: "Local MediaPipe DeepLabV3 with edge-aware refinement",
    localAssetPath: "models/mediapipe/segmenter/deeplab_v3.tflite",
    supportsWebGPU: false,
    supportsWasm: true,
    estimatedPerformance: "Slower",
    // QB-3: measured on `reports/127` — refinement did not clean edges, it
    // spread the base mask. On a close-up portrait opaque fell 60.8% -> 22.6%;
    // on a full-body shot it kept 92.4% *semi*-transparent background.
    estimatedQuality: "Softer, more translucent edge",
    offline: true,
    recommendedFor:
      "Only when the DeepLab Local cutout already covers the subject — the refine pass softens the mask it is given, it cannot restore a subject the model cut away. On a small or poorly detected subject it turns the background translucent instead of removing it.",
    enabled: true,
    pipeline: "deeplab-refine",
    preferredBackends: ["gpu", "cpu"],
    note: "Blends DeepLab confidence masks with local edge refinement; the result is softer and more transparent, not more complete.",
    segmentationMaxDimension: 640,
  },
  {
    id: "deeplab-hq-multipass",
    label: "DeepLab Multi-pass HQ",
    tier: "heavy",
    runtime: "mediapipe-tflite + worker-js",
    source: "Local multipass DeepLabV3 pipeline",
    localAssetPath: "models/mediapipe/segmenter/deeplab_v3.tflite",
    supportsWebGPU: false,
    supportsWasm: true,
    estimatedPerformance: "Heavy",
    // QB-3: "Highest local quality" measured as no such. On the two fixtures
    // this came out a wash with `deeplab-edge-refine` (close-up opaque 22.7%
    // vs 22.6%) at a higher browser cost — `reports/127`.
    estimatedQuality: "No gain over Edge Refine",
    offline: true,
    recommendedFor:
      "Nothing in particular — passes 2 and 3 re-segment the same frame and the refine step then softens the result. Use Edge Refine instead; it lands the same cutout for less waiting.",
    enabled: true,
    pipeline: "deeplab-hq",
    preferredBackends: ["gpu", "cpu"],
    note: "Extra DeepLab passes widen the translucent edge band; they do not recover a subject the model already excluded.",
    segmentationMaxDimension: 768,
    warning:
      "Heavy mode can be noticeably slower on integrated GPUs and mobile browsers.",
  },
];

export function getBackgroundRemovalTiers(): typeof BACKGROUND_REMOVAL_TIERS {
  return BACKGROUND_REMOVAL_TIERS;
}

export function getEnabledBackgroundRemovalModels(): BackgroundRemovalModelEntry[] {
  return BACKGROUND_REMOVAL_MODELS.filter((model) => model.enabled);
}

export function getBackgroundRemovalModelById(
  modelId: string | null | undefined,
): BackgroundRemovalModelEntry | null {
  return (
    getEnabledBackgroundRemovalModels().find((model) => model.id === modelId) ||
    null
  );
}

export function getModelsForTier(
  tierId: string,
): BackgroundRemovalModelEntry[] {
  return getEnabledBackgroundRemovalModels().filter(
    (model) => model.tier === tierId,
  );
}

export function getDefaultBackgroundRemovalModel():
  | BackgroundRemovalModelEntry | undefined {
  return (
    getBackgroundRemovalModelById("quickmatte-worker") ||
    // NOTE: `?? 0`-style guard is unnecessary — the static registry always has
    // entries; `!` keeps the JS fallback semantics identical.
    getEnabledBackgroundRemovalModels()[0]!
  );
}

export function getDefaultTier(): string {
  // NOTE: `!` — BACKGROUND_REMOVAL_TIERS is a static non-empty list.
  //
  // QB-4 measured the four tiers on two real photos (`reports/127`) and the
  // answer is not fast: on a close-up portrait fast keeps 64.6% of the frame at
  // 7.4% opaque (the subject dissolves) while `mediapipe-deeplab-balanced` keeps
  // 68.7% at 60.8% opaque, at the same ~6.4 s cost. Balanced is the default.
  //
  // It could not be applied in Q0, because `useBackgroundRemovalModels` used to
  // load the selected model on mount and DEC-Q4-1 forbids fetching model assets
  // merely because the page was opened. That mount load is gone: the model is
  // initialized by the run, behind the consent gate (QL-2), so this tier's
  // 2.65 MB of weights and 11.51 MB of MediaPipe runtime only move when the
  // user presses Download.
  //
  // `getDefaultBackgroundRemovalModel()` stays `quickmatte-worker` for a
  // different reason: `removalPipeline.resolveRuntime()` falls back to it when
  // no MediaPipe delegate can start, so the floor must be the worker-only entry
  // with no asset to fetch. The two defaults are not the same decision.
  return (
    getBackgroundRemovalModelById("mediapipe-deeplab-balanced")?.tier ||
    BACKGROUND_REMOVAL_TIERS[0]!.id
  );
}
