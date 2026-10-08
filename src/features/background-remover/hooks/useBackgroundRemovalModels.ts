import { useCallback, useEffect, useMemo, useState } from "react";
import {
  getBackgroundRemovalTiers,
  getDefaultTier,
  getModelsForTier,
  type BackgroundRemovalModelEntry,
  type BackgroundRemovalTier,
} from "../lib/modelRegistry.js";

export type BackgroundRemovalRuntimeInfo = {
  backend: string;
  note: string | null | undefined;
};

/** A resolved runtime tagged with the model that produced it. */
export type ResolvedBackgroundRemovalRuntime = BackgroundRemovalRuntimeInfo & {
  modelId: string;
};

export type BackgroundRemovalModelsState = ReturnType<
  typeof useBackgroundRemovalModels
>;

export default function useBackgroundRemovalModels() {
  const tiers = getBackgroundRemovalTiers();
  const [selectedTier, setSelectedTier] = useState<string>(getDefaultTier());
  const [selectedModelId, setSelectedModelId] = useState<string | null>(
    () => getModelsForTier(getDefaultTier())[0]?.id || null,
  );
  const [resolvedRuntime, setResolvedRuntime] =
    useState<ResolvedBackgroundRemovalRuntime | null>(null);

  // DEC-Q4-1 / QL-2: nothing loads on mount any more. The model is initialized
  // by the run itself (`removalPipeline.resolveRuntime`), and that path primes
  // the consent gate. This hook only reports what a run resolved to.
  const reportRuntime = useCallback(
    (runtime: ResolvedBackgroundRemovalRuntime) => {
      setResolvedRuntime(runtime);
    },
    [],
  );

  const filteredModels: BackgroundRemovalModelEntry[] = useMemo(
    () => getModelsForTier(selectedTier),
    [selectedTier],
  );

  const selectedTierMeta: BackgroundRemovalTier | undefined = useMemo(
    () => tiers.find((tier) => tier.id === selectedTier) || tiers[0],
    [selectedTier, tiers],
  );

  const selectedModel: BackgroundRemovalModelEntry | null = useMemo(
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

  // Only the model that was actually initialized gets to report a runtime:
  // switching models or tiers falls back to the static registry note.
  const runtimeInfo = useMemo<BackgroundRemovalRuntimeInfo | null>(
    () =>
      resolvedRuntime && resolvedRuntime.modelId === selectedModel?.id
        ? {
            backend: resolvedRuntime.backend,
            note: resolvedRuntime.note,
          }
        : null,
    [resolvedRuntime, selectedModel],
  );

  useEffect(() => {
    if (!filteredModels.some((model) => model.id === selectedModelId)) {
      setSelectedModelId(filteredModels[0]?.id || null);
    }
  }, [filteredModels, selectedModelId]);

  return {
    tiers,
    selectedTier,
    selectedTierMeta,
    selectedModelId,
    selectedModel,
    filteredModels,
    runtimeInfo,
    reportRuntime,
    setSelectedTier,
    setSelectedModelId,
  };
}
