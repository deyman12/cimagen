import { useEffect, useMemo, useRef, useState } from "react";
import type React from "react";
import {
  BACKGROUND_MODE_OPTIONS,
  DEFAULT_BACKGROUND_REMOVAL_SETTINGS,
  EXPORT_FORMATS,
  PREVIEW_MAX_DIMENSION,
  PREVIEW_SEGMENTATION_DIMENSION,
} from "../lib/backgroundRemovalConstants.js";
import type { BackgroundRemovalSettings } from "../lib/backgroundRemovalConstants.js";
import {
  drawCanvasSurface,
  loadImageElement,
  readFileAsDataUrl,
} from "../lib/backgroundRemovalHelpers.js";
import {
  removeBackground,
  type BackgroundRemovalPreview,
} from "../lib/removalPipeline.js";
import useBackgroundRemovalExport from "./useBackgroundRemovalExport.js";
import useBackgroundRemovalModels from "./useBackgroundRemovalModels.js";
import useImageComparisonSlider from "./useImageComparisonSlider.js";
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
      // Fall back to click if the browser blocks showPicker.
    }
  }

  input.click();
}

export type BackgroundRemoverViewModel = ReturnType<typeof useBackgroundRemover>;
export type BackgroundRemoverComparisonPreviewProps =
  BackgroundRemoverViewModel["comparisonPreview"];
export type BackgroundRemoverSettingsPanelProps =
  BackgroundRemoverViewModel["settingsPanel"];

export default function useBackgroundRemover() {
  const [imageSrc, setImageSrc] = useState<string | null>(null);
  const [imageFilename, setImageFilename] = useState("");
  const [backgroundImageSrc, setBackgroundImageSrc] = useState<string | null>(
    null,
  );
  const [backgroundFilename, setBackgroundFilename] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<BackgroundRemovalPreview | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [settings, setSettings] = useState<BackgroundRemovalSettings>(
    DEFAULT_BACKGROUND_REMOVAL_SETTINGS,
  );

  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const backgroundInputRef = useRef<HTMLInputElement | null>(null);
  const originalCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const resultCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const modelState = useBackgroundRemovalModels();
  const comparisonSlider = useImageComparisonSlider(50);

  const { isExporting, exportImage } = useBackgroundRemovalExport({
    imageSrc,
    backgroundImageSrc,
    settings,
    selectedModelId: modelState.selectedModel?.id,
    onError: setError,
  });

  useEffect(() => {
    if (!imageSrc || !modelState.selectedModel) {
      setResult(null);
      return undefined;
    }

    if (debounceRef.current) {
      clearTimeout(debounceRef.current);
    }

    let active = true;
    // Hoist the guarded model to a const so its non-null narrowing survives
    // into the timeout callback (same captured value; no behavior change).
    const selectedModel = modelState.selectedModel;
    debounceRef.current = setTimeout(async () => {
      setIsProcessing(true);
      setError(null);

      try {
        const backgroundImage =
          settings.backgroundMode === "image" && backgroundImageSrc
            ? await loadImageElement(
                backgroundImageSrc,
                "Failed to load replacement background.",
              )
            : null;

        const preview = await removeBackground(imageSrc, {
          ...settings,
          modelId: selectedModel.id,
          backgroundImage,
          previewMaxDimension: PREVIEW_MAX_DIMENSION,
          outputMaxDimension: PREVIEW_MAX_DIMENSION,
          segmentationMaxDimension:
            selectedModel.segmentationMaxDimension ||
            PREVIEW_SEGMENTATION_DIMENSION,
        });

        if (!active) return;
        drawCanvasSurface(originalCanvasRef.current, preview.originalCanvas);
        drawCanvasSurface(resultCanvasRef.current, preview.canvas);
        setResult(preview);
      } catch (processingError) {
        console.error(processingError);
        if (active) {
          // NOTE: cast mirrors the original `processingError.message` read.
          setError(
            (processingError as Error).message ||
              "Failed to remove background.",
          );
        }
      } finally {
        if (active) {
          setIsProcessing(false);
        }
      }
    }, 180);

    return () => {
      active = false;
      if (debounceRef.current) {
        clearTimeout(debounceRef.current);
      }
    };
  }, [imageSrc, backgroundImageSrc, modelState.selectedModel, settings]);

  const inputAccept = getImageAcceptAttribute();

  const updateSetting = <K extends keyof BackgroundRemovalSettings>(
    key: K,
    value: BackgroundRemovalSettings[K],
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
    } catch (readError) {
      // NOTE: cast mirrors the original `readError.message` read.
      setError((readError as Error).message);
    }
  };

  const handleBackgroundImage = async (file: File | null): Promise<void> => {
    if (!file) return;

    if (!isValidImage(file)) {
      setError("Please select a valid replacement background image.");
      return;
    }

    try {
      const dataUrl = await readFileAsDataUrl(file);
      setError(null);
      setBackgroundFilename(file.name);
      setBackgroundImageSrc(dataUrl);
    } catch (readError) {
      setError((readError as Error).message);
    }
  };

  const handleImageInputChange = (
    event: React.ChangeEvent<HTMLInputElement>,
  ): void => {
    handleFileSelect(event.target.files?.[0] || null);
    event.target.value = "";
  };

  const handleBackgroundInputChange = (
    event: React.ChangeEvent<HTMLInputElement>,
  ): void => {
    handleBackgroundImage(event.target.files?.[0] || null);
    event.target.value = "";
  };

  const removeImage = (): void => {
    setImageSrc(null);
    setImageFilename("");
    setResult(null);
    setError(null);
    if (imageInputRef.current) {
      imageInputRef.current.value = "";
    }
  };

  const clearBackgroundReplacement = (): void => {
    setBackgroundImageSrc(null);
    setBackgroundFilename("");
    if (backgroundInputRef.current) {
      backgroundInputRef.current.value = "";
    }
  };

  const resultSummary = useMemo<Array<[string, string]> | null>(() => {
    if (!result) return null;

    return [
      ["Model", result.model],
      ["Runtime", `${result.backend} / ${result.runtime}`],
      ["Preview", `${result.width} x ${result.height}`],
      ["Output", settings.backgroundMode],
    ];
  }, [result, settings.backgroundMode]);

  return {
    error,
    comparisonPreview: {
      inputAccept,
      imageInputRef,
      imageFilename,
      imageSrc,
      isProcessing,
      originalCanvasRef,
      resultCanvasRef,
      onFileSelect: handleFileSelect,
      onImageInputChange: handleImageInputChange,
      onOpenImagePicker: () => openFilePicker(imageInputRef.current),
      onRemoveImage: removeImage,
      comparisonSlider,
    },
    settingsPanel: {
      backgroundFilename,
      backgroundImageSrc,
      backgroundInputRef,
      backgroundModes: BACKGROUND_MODE_OPTIONS,
      exportFormats: EXPORT_FORMATS,
      hasImage: Boolean(imageSrc),
      inputAccept,
      isExporting,
      modelState,
      result,
      resultSummary,
      settings,
      onBackgroundInputChange: handleBackgroundInputChange,
      onClearBackgroundReplacement: clearBackgroundReplacement,
      onExport: exportImage,
      onOpenBackgroundPicker: () => openFilePicker(backgroundInputRef.current),
      onUpdateSetting: updateSetting,
    },
  };
}
