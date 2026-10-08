import { createCanvas } from "../../../../shared/lib/canvasUtils.js";
import {
  applyAdaptiveEnhance,
  applyColorFinish,
  applyNoiseReduction,
} from "../canvasUpscale.js";
import { clamp, ensureTensorflowBackend } from "../imageUpscalerHelpers.js";
import { capabilityForUrl } from "../../../../shared/model/modelAssets.js";
import { requireModels } from "../../../../shared/model/modelGate.js";
import type { Tensor3D } from "@tensorflow/tfjs";
import type {
  UpscalerInstance,
  UpscalerjsModelDefinition,
  UpscalerjsModelModule,
  UpscaleOptions,
  UpscaleStatusCallback,
  UpscalerMetaCanvas,
  UpscalerModelEntry,
  UpscalerRuntime,
} from "../upscalerTypes.js";

interface PostprocessProfile {
  detailAmount: number;
  sharpenAmount: number;
  noiseAmount: number;
  colorAmount: number;
  radius: number;
}

let UpscalerConstructorPromise: Promise<unknown> | null = null;

function getUpscalerConstructor(): Promise<unknown> {
  if (!UpscalerConstructorPromise) {
    UpscalerConstructorPromise = import("upscaler").then(
      (module) => module.default || module,
    );
  }

  return UpscalerConstructorPromise;
}

function getPatchSize(definition: UpscalerModelEntry, scale: number): number {
  return definition.patchSizes?.[scale] || definition.patchSizes?.default || 64;
}

function roundPatchSize(value: number): number {
  return Math.max(32, Math.round(value / 8) * 8);
}

function getAdaptivePatchSize(
  definition: UpscalerModelEntry,
  scale: number,
  sourceCanvas: HTMLCanvasElement,
  options: UpscaleOptions = {},
): number {
  const basePatchSize = getPatchSize(definition, scale);
  const longestEdge = Math.max(sourceCanvas.width, sourceCanvas.height);
  const totalPixels = sourceCanvas.width * sourceCanvas.height;
  // NOTE: navigator.deviceMemory is non-standard; typed locally as it is not in lib.dom.
  const deviceMemory =
    typeof navigator !== "undefined"
      ? (navigator as Navigator & { deviceMemory?: number }).deviceMemory || 8
      : 8;
  const hardwareConcurrency =
    typeof navigator !== "undefined" ? navigator.hardwareConcurrency || 8 : 8;
  let nextPatchSize = basePatchSize;

  if (totalPixels > 1800 * 1800 || longestEdge > 2200) {
    nextPatchSize -= 24;
  } else if (totalPixels > 1200 * 1200 || longestEdge > 1600) {
    nextPatchSize -= 16;
  } else if (totalPixels > 900 * 900 || longestEdge > 1200) {
    nextPatchSize -= 8;
  }

  if (deviceMemory <= 4) {
    nextPatchSize -= 16;
  } else if (deviceMemory <= 6) {
    nextPatchSize -= 8;
  }

  if (hardwareConcurrency <= 4) {
    nextPatchSize -= 8;
  }

  if (options.previewMaxDimension && longestEdge <= 720) {
    nextPatchSize += 8;
  }

  return roundPatchSize(clamp(nextPatchSize, 32, basePatchSize + 16));
}

function getPostprocessProfile(
  definition: UpscalerModelEntry,
  options: UpscaleOptions,
): PostprocessProfile {
  const detailStrength = options.detailStrength || 0;
  const sharpenStrength = options.sharpenStrength || 0;
  const noiseReduction = options.noiseReduction || 0;

  if (definition.tier === "fast") {
    return {
      detailAmount: detailStrength * 0.1,
      sharpenAmount: sharpenStrength * 0.18,
      noiseAmount: noiseReduction * 0.12,
      colorAmount: 0.01,
      radius: 1,
    };
  }

  if (definition.tier === "balanced") {
    return {
      detailAmount: detailStrength * 0.16,
      sharpenAmount: sharpenStrength * 0.24,
      noiseAmount: noiseReduction * 0.18,
      colorAmount: 0.02,
      radius: 1,
    };
  }

  if (definition.tier === "quality") {
    return {
      detailAmount: detailStrength * 0.22,
      sharpenAmount: sharpenStrength * 0.3,
      noiseAmount: noiseReduction * 0.22,
      colorAmount: 0.03,
      radius: 1,
    };
  }

  return {
    detailAmount: detailStrength * 0.28,
    sharpenAmount: sharpenStrength * 0.34,
    noiseAmount: noiseReduction * 0.26,
    colorAmount: 0.04,
    radius: 1,
  };
}

async function createUpscalerInstance(
  definition: UpscalerModelEntry,
  scale: number,
  onStatus?: UpscaleStatusCallback,
): Promise<UpscalerInstance> {
  onStatus?.(`Loading ${definition.label} runtime`);
  const tf = await ensureTensorflowBackend();
  // NOTE: dynamic `upscaler` import is cast to a minimal local interface
  // (UpscalerInstance) so we do not couple to its third-party type surface.
  const Upscaler = (await getUpscalerConstructor()) as unknown as new (
    options: unknown,
  ) => UpscalerInstance;
  const loader = definition.loaders?.[scale];
  if (!loader) {
    throw new Error(`${definition.label} does not support ${scale}x output.`);
  }

  onStatus?.(`Loading ${definition.label} ${scale}x model`);
  const modelModule = (await loader()) as UpscalerjsModelModule;
  const importedModelDefinition = (modelModule.default ||
    modelModule) as UpscalerjsModelDefinition;
  const remotePath =
    definition.remoteModelPaths?.[scale] || importedModelDefinition.path;

  // DEC-Q4-1 / QL-1: `new Upscaler(...)` below starts the weight fetch in its
  // constructor, so consent is taken here and the fetch is served from the
  // vault afterwards. Between 0.86 MB (Slim 2x) and 27.88 MB (Thick 4x), the
  // dialog states which before a byte moves.
  if (!remotePath) {
    throw new Error(`${definition.label} ${scale}x has no model URL.`);
  }
  await requireModels([capabilityForUrl(remotePath)]);

  const modelDefinition = {
    ...importedModelDefinition,
    path: remotePath,
    _internals: {
      ...(importedModelDefinition._internals || {}),
      path: remotePath,
    },
  };
  const upscaler = new Upscaler({
    model: modelDefinition,
    warmupSizes: [],
  });

  upscaler.__backend = tf.getBackend();

  return upscaler;
}

async function warmupPatchSize(
  upscaler: UpscalerInstance,
  definition: UpscalerModelEntry,
  scale: number,
  patchSize: number,
  warmedPatchSizes: Set<string>,
  onStatus?: UpscaleStatusCallback,
): Promise<void> {
  const warmupKey = `${scale}:${patchSize}`;
  if (warmedPatchSizes.has(warmupKey)) {
    return;
  }

  onStatus?.(`Warming ${patchSize}px patches`);
  await upscaler.warmup([{ patchSize, padding: definition.padding || 2 }], {
    awaitNextFrame: true,
  });
  warmedPatchSizes.add(warmupKey);
}

export function createRealUpscalerModel(
  definition: UpscalerModelEntry,
): UpscalerRuntime {
  const instances = new Map<number, Promise<UpscalerInstance>>();
  const warmedPatchSizes = new Set<string>();

  // The upscaler library's `ready` promise replays its first rejection forever
  // (CDN model fetch failures included), so an instance that failed anywhere in
  // its lifecycle must be evicted — warm marks and all — or every retry reuses
  // the poisoned promise and no new network request is ever made.
  function purgeFailedScale(scale: number, failed: Promise<UpscalerInstance>) {
    if (instances.get(scale) === failed) {
      instances.delete(scale);
    }
    for (const key of warmedPatchSizes) {
      if (key.startsWith(`${scale}:`)) {
        warmedPatchSizes.delete(key);
      }
    }
  }

  return {
    ...definition,
    async upscale(
      sourceCanvas: HTMLCanvasElement,
      options: UpscaleOptions = {},
      onStatus?: UpscaleStatusCallback,
    ): Promise<HTMLCanvasElement> {
      const scale = options.scale || definition.scaleOptions?.[0] || 2;

      if (!instances.has(scale)) {
        instances.set(
          scale,
          createUpscalerInstance(definition, scale, onStatus),
        );
      }

      // NOTE: `instances` is populated on the line above whenever absent; the
      // original JS relied on get() always resolving here.
      const instancePromise = instances.get(scale)!;
      try {
        const upscaler = await instancePromise;
        const patchSize = getAdaptivePatchSize(
          definition,
          scale,
          sourceCanvas,
          options,
        );
        onStatus?.(`Downloading ${definition.label} assets if needed`);
        await warmupPatchSize(
          upscaler,
          definition,
          scale,
          patchSize,
          warmedPatchSizes,
          onStatus,
        );
        onStatus?.(`Upscaling ${scale}x with ${patchSize}px patches`);

        // The library's base64 output path ends in `tf.tidy(() => tensor.dataSync())`.
        // tfjs scans the tidy result with Object.keys(), which throws
        // `RangeError: Invalid array length` for typed arrays of >= 2^27 elements
        // (any output >= 33.5 MP) and allocates O(width*height) transient JS
        // strings below that. Request the raw tensor and rasterize it ourselves.
        const result = await upscaler.upscale(sourceCanvas, {
          output: "tensor",
          awaitNextFrame: true,
          patchSize,
          padding: definition.padding || 2,
          progress: (percent) => {
            // One number, two consumers (A8-C5): the preview reads the rounded
            // text, a progress bar needs the same value structurally. Emitting
            // `shown / 100` instead of the raw fraction keeps the two from
            // disagreeing by a rounding step.
            const shown = Math.max(1, Math.round(percent * 100));
            onStatus?.(`Upscaling ${shown}%`, shown / 100);
          },
        });

        const tensor = result as Tensor3D | null;
        if (!tensor || typeof (tensor as { rank?: unknown }).rank !== "number" || tensor.rank !== 3) {
          throw new Error(
            `${definition.label} returned an invalid upscale result.`,
          );
        }

        const expectedWidth = sourceCanvas.width * scale;
        const expectedHeight = sourceCanvas.height * scale;
        const [outHeight, outWidth] = tensor.shape;

        if (outWidth !== expectedWidth || outHeight !== expectedHeight) {
          throw new Error(
            `${definition.label} returned an unexpected output size (${outWidth}x${outHeight}) instead of ${expectedWidth}x${expectedHeight}.`,
          );
        }

        onStatus?.("Post-processing output");
        const canvas = createCanvas(outWidth, outHeight);
        try {
          const tf = await ensureTensorflowBackend();
          const pixels = tf.tidy(
            () => tensor.clipByValue(0, 255).round().cast("int32") as Tensor3D,
          );
          try {
            await tf.browser.toPixels(pixels, canvas);
          } finally {
            pixels.dispose();
          }
        } finally {
          if (!tensor.isDisposed) {
            tensor.dispose();
          }
        }

        const profile = getPostprocessProfile(definition, options);

        if ((options.noiseReduction ?? 0) > 0) {
          applyNoiseReduction(canvas, profile.noiseAmount, profile.radius);
        }

        if (options.adaptiveSharpen) {
          applyAdaptiveEnhance(canvas, {
            detailAmount: profile.detailAmount,
            sharpenAmount: profile.sharpenAmount,
            preserveEdges: options.preserveEdges,
            noiseReduction: profile.noiseAmount * 0.25,
            radius: profile.radius,
          });
        }

        applyColorFinish(canvas, profile.colorAmount);
        (canvas as UpscalerMetaCanvas).__upscalerMeta = {
          backend: upscaler.__backend || "cpu",
          remoteModelPath: definition.remoteModelPaths?.[scale] || null,
        };
        return canvas;
      } catch (error) {
        purgeFailedScale(scale, instancePromise);
        throw error;
      }
    },
  };
}
