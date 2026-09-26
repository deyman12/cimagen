import { useEffect, useMemo, useState } from "react";
import {
  getBackgroundRemovalTiers,
  getDefaultTier,
  getModelsForTier,
  type BackgroundRemovalModelEntry,
  type BackgroundRemovalTier,
} from "../lib/modelRegistry.js";
import { loadBackgroundRemovalModel } from "../lib/modelLoader.js";

export type BackgroundRemovalRuntimeInfo = {
  backend: string;
  note: string | undefined;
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
  const [runtimeInfo, setRuntimeInfo] =
    useState<BackgroundRemovalRuntimeInfo | null>(null);
  const [isModelLoading, setIsModelLoading] = useState(false);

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

  useEffect(() => {
    if (!selectedModel) {
      setRuntimeInfo(null);
      return undefined;
    }

    let active = true;
    setIsModelLoading(true);

    loadBackgroundRemovalModel(selectedModel.id)
      .then((runtime) => {
        if (!active) return;
        setRuntimeInfo({
          backend: runtime.backend,
          note: runtime.note,
        });
      })
      .catch((error: unknown) => {
        if (!active) return;
        setRuntimeInfo({
          backend: "unavailable",
          // NOTE: cast mirrors the original `error.message` property read;
          // loaders reject with Error instances.
          note: (error as Error).message || selectedModel.note,
        });
      })
      .finally(() => {
        if (active) {
          setIsModelLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, [selectedModel]);

  return {
    tiers,
    selectedTier,
    selectedTierMeta,
    selectedModelId,
    selectedModel,
    filteredModels,
    runtimeInfo,
    isModelLoading,
    setSelectedTier,
    setSelectedModelId,
  };
}
