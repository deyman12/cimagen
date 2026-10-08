import { useCallback, useMemo, useRef } from "react";
import { downloadCanvas } from "../../../shared/lib/exportImage.js";
import type { ImageFormat } from "../../../shared/lib/exportTypes.js";
import { announce } from "../../../shared/lib/liveAnnouncer.js";
import useExportSingleFlight from "../../../shared/hooks/useExportSingleFlight.js";
import usePerFormatExportFlag from "../../../shared/hooks/usePerFormatExportFlag.js";
import { getTimestamp, upscaleImage, upscaleProgressState } from "../lib/index.js";
import type { UpscaleStatusCallback } from "../lib/index.js";
import type { UpscalerModelEntry, UpscalerSettings } from "../lib/index.js";
import useUpscalerLoading from "./useUpscalerLoading.js";

interface UseUpscalerExportParams {
  imageSrc: string | null;
  selectedModel: UpscalerModelEntry | null;
  settings: UpscalerSettings;
  onError: (message: string | null) => void;
}

export default function useUpscalerExport({
  imageSrc,
  selectedModel,
  settings,
  onError,
}: UseUpscalerExportParams) {
  const {
    exportingFormats,
    beginExport,
    endExport,
  } = usePerFormatExportFlag();

  const flight = useExportSingleFlight();
  const {
    isLoading: exportRunning,
    loadingLabel: exportElapsedLabel,
    percent: exportPercent,
    startLoading,
    status: exportStatus,
    stopLoading,
    updateLoadingStatus,
  } = useUpscalerLoading();
  const announcedStageRef = useRef("");

  // The stream is the app's own (`upscalePipeline` / `createRealUpscalerModel`),
  // so every line here is a stage the pipeline actually reached. Percent arrives
  // only on the inference ticks the library measures; every other stage clears it
  // and the surface renders indeterminate (A8-C5: fabricated progress was the
  // thing this item was told never to ship).
  const handleStatus = useCallback<UpscaleStatusCallback>(
    (message, percent) => {
      const state = upscaleProgressState(message, percent);
      updateLoadingStatus(state.message, state.percent ?? undefined);
      if (state.stage && state.stage !== announcedStageRef.current) {
        announcedStageRef.current = state.stage;
        announce(state.stage);
      }
    },
    [updateLoadingStatus],
  );

  const isAnyExporting = useMemo(
    () => Object.values(exportingFormats).some(Boolean),
    [exportingFormats],
  );

  // QB-5 (investigation 03 §F.3): before this cache every export *format*
  // re-ran the full-resolution inference (~40 s per extra format measured).
  // One entry, keyed on the exact inputs of the operation; any change to the
  // image, model or settings replaces it on the next run.
  const fullResCacheRef = useRef<{
    imageSrc: string;
    modelId: string;
    settingsKey: string;
    canvas: HTMLCanvasElement;
  } | null>(null);

  const exportUpscaledImage = async (format: string): Promise<void> => {
    // Single-flight: the first export of an operation runs the full-resolution
    // upscale (~200 s of GPU inference for a 12 MP photo on desktop), and two
    // concurrent ones would contend on the single TFJS backend before the
    // result cache below could be filled. The guard still costs nothing: since
    // QB-5 a second format reuses that run instead of repeating it, so it is
    // fast enough that no user needs two in flight.
    if (!imageSrc || !selectedModel || isAnyExporting) return;
    // `isAnyExporting` is state, so a second click inside the same task still
    // reads `false`; the ref guard closes that window (B13).
    if (!flight.tryBegin()) return;

    beginExport(format);
    onError(null);
    announcedStageRef.current = "";
    const settingsKey = JSON.stringify(settings);
    const cached = fullResCacheRef.current;
    const reuse =
      cached !== null &&
      cached.imageSrc === imageSrc &&
      cached.modelId === selectedModel.id &&
      cached.settingsKey === settingsKey;
    // QB-6: the restart of the progress bar was the friction QA hit, not the
    // second pass itself — say what this run is before it shows anything.
    startLoading(
      reuse
        ? "Reusing the full-resolution result"
        : "Exporting at full resolution",
    );

    try {
      let canvas: HTMLCanvasElement;
      if (reuse && cached) {
        canvas = cached.canvas;
        // The stage sentence goes to the live region so the reuse is audible,
        // not just visible for one frame.
        announce("Reusing the full-resolution result");
      } else {
        const result = await upscaleImage(imageSrc, {
          ...settings,
          modelId: selectedModel.id,
          onStatus: handleStatus,
        });
        fullResCacheRef.current = {
          imageSrc,
          modelId: selectedModel.id,
          settingsKey,
          canvas: result.canvas,
        };
        canvas = result.canvas;
      }
      await downloadCanvas(
        canvas,
        `upscale_${getTimestamp()}`,
        // NOTE: format strings come from UPSCALE_EXPORT_FORMATS (png/jpg/webp),
        // which match the shared ImageFormat union; the cast preserves behavior.
        format as ImageFormat,
        format === "webp" ? 0.92 : 0.95,
      );
    } catch (error: unknown) {
      console.error(error);
      const message = (error as { message?: string } | null)?.message;
      onError(message || "Failed to export upscaled image.");
    } finally {
      stopLoading();
      flight.end();
      endExport(format);
    }
  };

  return {
    exportUpscaledImage,
    exportingFormats,
    isAnyExporting,
    exportProgress: {
      running: exportRunning,
      message: exportStatus,
      percent: exportPercent,
      elapsedLabel: exportElapsedLabel,
    },
  };
}
