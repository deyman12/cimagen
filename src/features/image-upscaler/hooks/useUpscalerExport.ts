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

  const exportUpscaledImage = async (format: string): Promise<void> => {
    // Single-flight: each export re-runs the full-resolution upscale (~200 s
    // of GPU inference for a 12 MP photo on desktop). Two concurrent exports
    // contend on the single TFJS backend and both finish together — pure
    // wasted work. Match the background-remover's global export guard.
    if (!imageSrc || !selectedModel || isAnyExporting) return;
    // `isAnyExporting` is state, so a second click inside the same task still
    // reads `false`; the ref guard closes that window (B13).
    if (!flight.tryBegin()) return;

    beginExport(format);
    onError(null);
    announcedStageRef.current = "";
    startLoading("Exporting at full resolution");

    try {
      const result = await upscaleImage(imageSrc, {
        ...settings,
        modelId: selectedModel.id,
        onStatus: handleStatus,
      });
      await downloadCanvas(
        result.canvas,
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
