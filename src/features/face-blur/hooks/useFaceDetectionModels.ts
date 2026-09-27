import { useCallback, useEffect, useMemo, useState } from "react";
import {
  getDefaultTier,
  getFaceBlurTiers,
  getModelsForTier,
} from "../lib/modelRegistry.js";

/**
 * Resolved-detector info shown in the model card. Reported by the first real
 * detection (see `useFaceBlur` → `detectFaces`), never by an eager mount-time
 * preload — initializing a MediaPipe strategy downloads its WASM and model
 * assets, which should only happen once the user supplies an image.
 */
export interface FaceDetectionRuntimeInfo {
  backend: string;
  note: string;
}

/** A resolved detector tagged with the model that produced it. */
export interface ResolvedRuntime extends FaceDetectionRuntimeInfo {
  modelId: string;
}

export type FaceDetectionModelsViewModel = ReturnType<
  typeof useFaceDetectionModels
>;

export default function useFaceDetectionModels() {
  const tiers = getFaceBlurTiers();
  const [selectedTier, setSelectedTier] = useState(getDefaultTier());
  const [selectedModelId, setSelectedModelId] = useState<string | null>(
    () => getModelsForTier(getDefaultTier())[0]?.id || null,
  );
  const [resolvedRuntime, setResolvedRuntime] =
    useState<ResolvedRuntime | null>(null);

  const filteredModels = useMemo(
    () => getModelsForTier(selectedTier),
    [selectedTier],
  );

  const selectedTierMeta = useMemo(
    () => tiers.find((tier) => tier.id === selectedTier) || tiers[0],
    [selectedTier, tiers],
  );

  const selectedModel = useMemo(
    () =>
      filteredModels.find((model) => model.id === selectedModelId) ||
      filteredModels[0] ||
      null,
    [filteredModels, selectedModelId],
  );

  useEffect(() => {
    if (!filteredModels.some((model) => model.id === selectedModelId)) {
      setSelectedModelId(filteredModels[0]?.id || null);
    }
  }, [filteredModels, selectedModelId]);

  // The model card only shows resolved-detector info for the model that was
  // actually initialized by a detection run; switching models falls back to
  // the static registry note without preloading any assets.
  const runtimeInfo = useMemo(
    () =>
      resolvedRuntime && resolvedRuntime.modelId === selectedModel?.id
        ? { backend: resolvedRuntime.backend, note: resolvedRuntime.note }
        : null,
    [resolvedRuntime, selectedModel],
  );

  const reportRuntimeInfo = useCallback((runtime: ResolvedRuntime) => {
    setResolvedRuntime(runtime);
  }, []);

  return {
    tiers,
    selectedTier,
    selectedTierMeta,
    selectedModelId,
    selectedModel,
    filteredModels,
    runtimeInfo,
    reportRuntimeInfo,
    setSelectedTier,
    setSelectedModelId,
  };
}
