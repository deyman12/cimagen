import { useEffect, useMemo, useState } from "react";
import {
  getDefaultTier,
  getFaceBlurTiers,
  getModelsForTier,
} from "../lib/modelRegistry.js";
import { loadFaceBlurModel } from "../lib/modelLoader.js";

/** Best-effort message extraction; preserves the original `.message || fallback` reads. */
function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "";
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
  const [runtimeInfo, setRuntimeInfo] = useState<{
    backend: string;
    note: string;
  } | null>(null);
  const [isModelLoading, setIsModelLoading] = useState(false);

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

  useEffect(() => {
    if (!selectedModel) {
      setRuntimeInfo(null);
      return undefined;
    }

    let active = true;
    setIsModelLoading(true);

    loadFaceBlurModel(selectedModel.id)
      .then((runtime) => {
        if (!active) return;
        setRuntimeInfo({ backend: runtime.backend, note: runtime.note });
      })
      .catch((error) => {
        if (!active) return;
        setRuntimeInfo({
          backend: "unavailable",
          note: getErrorMessage(error) || selectedModel.note,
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
