import { createRealUpscalerModel } from "./createRealUpscalerModel.js";
import type { UpscalerModelEntry, UpscalerRuntime } from "../upscalerTypes.js";

export async function createUpscalerModel(
  definition: UpscalerModelEntry,
): Promise<UpscalerRuntime> {
  return createRealUpscalerModel(definition);
}
