import { useEffect, useMemo, useRef, useState } from "react";
import type { ChangeEvent } from "react";
import {
  DEFAULT_UPSCALER_SETTINGS,
  drawCanvasSurface,
  formatDuration,
  PREVIEW_MAX_DIMENSIONS,
  readFileAsDataUrl,
  resizeCanvas,
  upscaleImage,
  UPSCALE_EXPORT_FORMATS,
} from "../lib/index.js";
import type { UpscaledResult, UpscalerSettings } from "../lib/index.js";
import useBeforeAfterSlider from "./useBeforeAfterSlider.js";
import useUpscalerExport from "./useUpscalerExport.js";
import useUpscalerLoading from "./useUpscalerLoading.js";
import useUpscalerModels from "./useUpscalerModels.js";
import {
  getImageAcceptAttribute,
  isValidImage,
  isValidSize,
} from "../../../shared/lib/fileValidation.js";

function openFilePicker(input: HTMLInputElement | null): void {
  if (!input) return;

  if (typeof input.showPicker === "function") {
    try {
      input.showPicker();
      return;
    } catch {
      // Fall back to click if showPicker is unavailable.
    }
  }

  input.click();
}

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
  const [settings, setSettings] = useState<UpscalerSettings>(
    DEFAULT_UPSCALER_SETTINGS,
  );
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const originalCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const resultCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const comparisonSlider = useBeforeAfterSlider(50);
  const loadingState = useUpscalerLoading();
  const modelState = useUpscalerModels();
  const { exportUpscaledImage, exportingFormats, isAnyExporting } =
    useUpscalerExport({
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
      loadingState.startLoading("Loading model");
      setError(null);

      try {
        const result = await upscaleImage(src, {
          ...settings,
          modelId: selectedModel.id,
          previewMaxDimension:
            selectedModel.previewMaxDimension ||
            PREVIEW_MAX_DIMENSIONS.balanced,
          onStatus: loadingState.updateLoadingStatus,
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
    imageSrc,
    loadingState.startLoading,
    loadingState.stopLoading,
    loadingState.updateLoadingStatus,
    modelState.selectedModel,
    settings,
  ]);

  const updateSetting = <K extends keyof UpscalerSettings>(
    key: K,
    value: UpscalerSettings[K],
  ): void => {
    setSettings((current) => ({ ...current, [key]: value }));
  };

  const handleFileSelect = async (file: File | null): Promise<void> => {
    if (!file) return;

    if (!isValidImage(file)) {
      setError("Please select a valid image file (PNG, JPG, or WEBP).");
      return;
    }

    if (!isValidSize(file, 20)) {
      setError("Image is too large. Please use an image under 20MB.");
      return;
    }

    try {
      const dataUrl = await readFileAsDataUrl(file);
      setError(null);
      setImageFilename(file.name);
      setImageSrc(dataUrl);
    } catch (readError: unknown) {
      const message = (readError as { message?: string } | null)?.message;
      setError(message ?? null);
    }
  };

  const handleImageInputChange = (
    event: ChangeEvent<HTMLInputElement>,
  ): void => {
    handleFileSelect(event.target.files?.[0] || null);
    event.target.value = "";
  };

  const removeImage = (): void => {
    setImageSrc(null);
    setImageFilename("");
    setPreviewResult(null);
    setError(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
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
      loadingStatus: loadingState.status,
      onFileSelect: handleFileSelect,
      onImageInputChange: handleImageInputChange,
      onOpenImagePicker: () => openFilePicker(fileInputRef.current),
      onRemoveImage: removeImage,
      originalCanvasRef,
      processedCanvasRef: resultCanvasRef,
    },
    resultDetailsCard: {
      exportFormats: UPSCALE_EXPORT_FORMATS,
      hasImage: Boolean(imageSrc),
      exportingFormats,
      isAnyExporting,
      onExport: exportUpscaledImage,
      resultSummary,
      selectedModel: modelState.selectedModel,
      upscaleScale: settings.scale,
    },
    settingsCard: {
      hasImage: Boolean(imageSrc),
      modelState,
      performanceWarning,
      settings,
      onUpdateSetting: updateSetting,
    },
  };
}
