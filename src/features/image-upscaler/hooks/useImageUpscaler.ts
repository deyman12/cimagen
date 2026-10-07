import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  DEFAULT_UPSCALER_SETTINGS,
  formatDuration,
  PREVIEW_MAX_DIMENSIONS,
  resizeCanvas,
  upscaleImage,
  upscaleProgressState,
  UPSCALE_EXPORT_FORMATS,
} from "../lib/index.js";
import type { UpscaledResult } from "../lib/index.js";
import { drawCanvasSurface } from "../../../shared/lib/canvasUtils.js";
import { announce } from "../../../shared/lib/liveAnnouncer.js";
import useBeforeAfterSlider from "../../../shared/hooks/useBeforeAfterSlider.js";
import useUpscalerExport from "./useUpscalerExport.js";
import useUpscalerLoading from "./useUpscalerLoading.js";
import useUpscalerModels from "./useUpscalerModels.js";
import useImageFileInput from "../../../shared/hooks/useImageFileInput.js";
import useResettableSettings from "../../../shared/hooks/useResettableSettings.js";
import { getImageAcceptAttribute } from "../../../shared/lib/fileValidation.js";

export type ImageUpscalerViewModel = ReturnType<typeof useImageUpscaler>;
export type UpscalerPreviewCardProps = ImageUpscalerViewModel["previewCard"];
export type UpscalerResultDetailsCardProps =
  ImageUpscalerViewModel["resultDetailsCard"];
export type UpscalerSettingsCardProps =
  ImageUpscalerViewModel["settingsCard"];

export default function useImageUpscaler() {
  const [imageSrc, setImageSrc] = useState<string | null>(null);
  const [imageFilename, setImageFilename] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [previewResult, setPreviewResult] = useState<UpscaledResult | null>(
    null,
  );
  const { settings, setSettings, updateSetting, resetSettings, isDirty } =
    useResettableSettings(DEFAULT_UPSCALER_SETTINGS);
  const fileInput = useImageFileInput({
    acceptPaste: true,
    onError: setError,
    onFileAccepted: (file) => setImageFilename(file.name),
    onImage: (_file, src) => setImageSrc(src || null),
  });
  const fileInputRef = fileInput.inputRef;
  const originalCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const resultCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const comparisonSlider = useBeforeAfterSlider(50);
  const loadingState = useUpscalerLoading();
  const { updateLoadingStatus } = loadingState;
  const announcedStageRef = useRef("");

  // The preview pass and the export pass are the same pipeline observed at
  // different moments (A8-C5), so both fold their `onStatus` emissions through
  // `upscaleProgressState`: the fraction the library reports becomes a 0-100
  // number, and a stage that arrives without one clears it instead of keeping
  // the last value. Feeding the hook's setter directly — which is what this
  // path did before IN-05 — stored the raw 0-1 fraction and never rendered it.
  const applyPipelineStatus = useCallback(
    (message: string, percent?: number) => {
      const state = upscaleProgressState(message, percent);
      updateLoadingStatus(state.message, state.percent ?? undefined);
      if (state.stage && state.stage !== announcedStageRef.current) {
        announcedStageRef.current = state.stage;
        announce(state.stage);
      }
    },
    [updateLoadingStatus],
  );

  const modelState = useUpscalerModels();
  const {
    exportUpscaledImage,
    exportingFormats,
    isAnyExporting,
    exportProgress,
  } = useUpscalerExport({
    imageSrc,
    selectedModel: modelState.selectedModel,
    settings,
    onError: setError,
  });

  useEffect(() => {
    if (!modelState.selectedModel) {
      return;
    }

    if (!modelState.selectedModel.scaleOptions.includes(settings.scale)) {
      setSettings((current) => ({
        ...current,
        // NOTE: scaleOptions is statically non-empty ([2, 4]).
        scale: modelState.selectedModel!.scaleOptions[0]!,
      }));
    }
  }, [modelState.selectedModel, settings.scale]);

  useEffect(() => {
    if (!imageSrc || !modelState.selectedModel) {
      setPreviewResult(null);
      return undefined;
    }

    if (debounceRef.current) {
      clearTimeout(debounceRef.current);
    }

    // NOTE: captured into a local so the async closure keeps the non-null
    // narrowing (state `imageSrc` is a const and narrows across closures).
    const selectedModel = modelState.selectedModel;
    const src = imageSrc;
    let active = true;
    debounceRef.current = setTimeout(async () => {
      announcedStageRef.current = "";
      loadingState.startLoading("Loading model");
      setError(null);

      try {
        const result = await upscaleImage(src, {
          ...settings,
          modelId: selectedModel.id,
          previewMaxDimension:
            selectedModel.previewMaxDimension ||
            PREVIEW_MAX_DIMENSIONS.balanced,
          onStatus: applyPipelineStatus,
        });

        if (!active) return;
        const comparisonCanvas = resizeCanvas(
          result.inputCanvas,
          result.canvas.width,
          result.canvas.height,
          {
            imageSmoothingEnabled: true,
            imageSmoothingQuality: "high",
          },
        );
        drawCanvasSurface(originalCanvasRef.current, comparisonCanvas);
        drawCanvasSurface(resultCanvasRef.current, result.canvas);
        setPreviewResult(result);
      } catch (processingError: unknown) {
        console.error(processingError);
        if (active) {
          const message = (processingError as { message?: string } | null)
            ?.message;
          setError(message || "Failed to build upscale preview.");
          setPreviewResult(null);
        }
      } finally {
        if (active) {
          loadingState.stopLoading();
        }
      }
    }, 160);

    return () => {
      active = false;
      if (debounceRef.current) {
        clearTimeout(debounceRef.current);
      }
    };
  }, [
    applyPipelineStatus,
    imageSrc,
    loadingState.startLoading,
    loadingState.stopLoading,
    modelState.selectedModel,
    settings,
  ]);

  const removeImage = (): void => {
    setImageSrc(null);
    setImageFilename("");
    setPreviewResult(null);
    setError(null);
    fileInput.clearInput();
  };

  const resultSummary = useMemo<Array<[string, string]>>(() => {
    if (!previewResult || !modelState.selectedModel) {
      return [
        ["Source", "-"],
        ["Output", "-"],
        ["Model", modelState.selectedModel?.label || "-"],
        ["Preview time", "-"],
      ];
    }

    return [
      [
        "Source",
        `${previewResult.sourceWidth} x ${previewResult.sourceHeight}`,
      ],
      [
        "Output",
        `${previewResult.expectedOutputWidth} x ${previewResult.expectedOutputHeight}`,
      ],
      ["Model", previewResult.model],
      ["Preview time", formatDuration(previewResult.processingTimeMs)],
    ];
  }, [modelState.selectedModel, previewResult]);

  const performanceWarning = useMemo<string | null>(() => {
    const sourceWidth = previewResult?.sourceWidth || 0;
    const sourceHeight = previewResult?.sourceHeight || 0;
    const isLargeSource = sourceWidth * sourceHeight >= 1800 * 1200;

    if (
      modelState.selectedModel?.tier === "heavy" &&
      settings.scale === 4 &&
      isLargeSource
    ) {
      return "Heavy 4x on large images can use substantial memory and take longer. If the browser feels slow, try Quality 2x first.";
    }

    return null;
  }, [
    modelState.selectedModel?.tier,
    previewResult?.sourceHeight,
    previewResult?.sourceWidth,
    settings.scale,
  ]);

  return {
    error,
    previewCard: {
      comparisonSlider,
      fileInputRef,
      hasImage: Boolean(imageSrc),
      imageFilename,
      inputAccept: getImageAcceptAttribute(),
      isBusy: loadingState.isLoading,
      loadingElapsed: loadingState.loadingLabel,
      loadingPercent: loadingState.percent,
      loadingStatus: loadingState.status,
      onFileSelect: fileInput.selectFile,
      onImageInputChange: fileInput.onInputChange,
      onOpenImagePicker: fileInput.open,
      onRemoveImage: removeImage,
      originalCanvasRef,
      processedCanvasRef: resultCanvasRef,
    },
    resultDetailsCard: {
      exportFormats: UPSCALE_EXPORT_FORMATS,
      hasImage: Boolean(imageSrc),
      exportingFormats,
      isAnyExporting,
      exportProgress,
      onExport: exportUpscaledImage,
      resultSummary,
      selectedModel: modelState.selectedModel,
      upscaleScale: settings.scale,
    },
    settingsCard: {
      canResetSettings: isDirty,
      onResetSettings: resetSettings,
      hasImage: Boolean(imageSrc),
      modelState,
      performanceWarning,
      settings,
      onUpdateSetting: updateSetting,
    },
  };
}
