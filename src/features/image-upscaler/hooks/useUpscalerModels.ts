import { useEffect, useMemo, useState } from "react";
import {
  getDefaultUpscalerTier,
  getModelsForTier,
  getUpscalerTiers,
  loadUpscalerModel,
} from "../lib/index.js";
import type { UpscalerModelEntry } from "../lib/index.js";

/** Model-selector state slice, consumed by UpscalerModelSelector. */
export type UpscalerModelState = ReturnType<typeof useUpscalerModels>;

interface UpscalerRuntimeInfo {
  backend: string;
  usesCdn: boolean;
  runtime: string;
  note: string;
}

export default function useUpscalerModels() {
  const tiers = getUpscalerTiers();
  const [selectedTier, setSelectedTier] = useState<string>(
    getDefaultUpscalerTier(),
  );
  const [selectedModelId, setSelectedModelId] = useState<string | null>(
    () => getModelsForTier(getDefaultUpscalerTier())[0]?.id || null,
  );
  const [runtimeInfo, setRuntimeInfo] = useState<UpscalerRuntimeInfo | null>(
    null,
  );
  const [isModelLoading, setIsModelLoading] = useState(false);

  const filteredModels = useMemo<UpscalerModelEntry[]>(
    () => getModelsForTier(selectedTier),
    [selectedTier],
  );
  const selectedTierMeta = useMemo(
    () => tiers.find((tier) => tier.id === selectedTier) || tiers[0],
    [selectedTier, tiers],
  );
  const selectedModel = useMemo<UpscalerModelEntry | null>(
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

    loadUpscalerModel(selectedModel.id)
      .then((runtime) => {
        if (!active) return;
        setRuntimeInfo({
          backend: runtime.backend || runtime.backendLabel || "webgl-or-cpu",
          usesCdn: Boolean(runtime.remoteModelPaths),
          runtime: runtime.runtime,
          note: selectedModel.recommendedFor,
        });
      })
      .catch((error: unknown) => {
        if (!active) return;
        const message = (error as { message?: string } | null)?.message;
        setRuntimeInfo({
          backend: "unavailable",
          usesCdn: Boolean(selectedModel.remoteModelPaths),
          runtime: "unavailable",
          note: message || selectedModel.recommendedFor,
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
    filteredModels,
    isModelLoading,
    runtimeInfo,
    selectedModel,
    selectedModelId,
    selectedTier,
    selectedTierMeta,
    setSelectedModelId,
    setSelectedTier,
    tiers,
  };
}
