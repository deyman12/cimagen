import {
  getDefaultUpscalerModel,
  getUpscalerModelById,
} from "./modelRegistry.js";
import type {
  UpscalerModelEntry,
  UpscalerRuntime,
} from "./upscalerTypes.js";

/** Minimal shape of a dynamically imported model factory module. */
type UpscalerModelFactory = {
  createUpscalerModel: (
    definition: UpscalerModelEntry,
  ) => Promise<UpscalerRuntime>;
};

const runtimeCache = new Map<string, Promise<UpscalerRuntime>>();

export async function loadUpscalerModel(
  modelId?: string,
): Promise<UpscalerRuntime> {
  const model = getUpscalerModelById(modelId ?? "") || getDefaultUpscalerModel();

  if (!runtimeCache.has(model.id)) {
    const runtimePromise = model
      .loader()
      .then((module) => (module as UpscalerModelFactory).createUpscalerModel(model))
      .catch((error: unknown) => {
        // A failed runtime import must not stay cached forever: evict so the
        // next attempt re-imports instead of replaying the same rejection.
        if (runtimeCache.get(model.id) === runtimePromise) {
          runtimeCache.delete(model.id);
        }
        throw error;
      });
    runtimeCache.set(model.id, runtimePromise);
  }

  // NOTE: set on the line above whenever absent; get() always resolves here.
  return runtimeCache.get(model.id)!;
}
