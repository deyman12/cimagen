import { openFilePicker } from "../../../shared/lib/filePicker.js";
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
import { drawCanvasSurface, loadImageElement } from "../lib/backgroundRemovalHelpers.js";
import { readFileAsDataUrl } from "../../../shared/lib/readFileAsDataUrl.js";
import {
  removeBackground,
  type BackgroundRemovalPreview,
} from "../lib/removalPipeline.js";
import useBackgroundRemovalExport from "./useBackgroundRemovalExport.js";
import useBackgroundRemovalModels from "./useBackgroundRemovalModels.js";
import useBeforeAfterSlider from "../../../shared/hooks/useBeforeAfterSlider.js";
import useImageFileInput from "../../../shared/hooks/useImageFileInput.js";
import {
  getImageAcceptAttribute,
  isValidImage,
} from "../../../shared/lib/fileValidation.js";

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

  // Shared single-image chooser (CQ-111). The replacement-background input
  // below stays local: it validates with a different message and skips the
  // size check, so it is RELATED-BUT-DIFFERENT, not duplicated.
  const fileInput = useImageFileInput({
    onError: setError,
    onFileAccepted: (file) => setImageFilename(file.name),
    onImage: (_file, src) => setImageSrc(src),
  });
  const imageInputRef = fileInput.inputRef;
  const backgroundInputRef = useRef<HTMLInputElement | null>(null);
  const originalCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const resultCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const modelState = useBackgroundRemovalModels();
  const comparisonSlider = useBeforeAfterSlider(50);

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

  const handleBackgroundImage = async (file: File | null): Promise<void> => {
    if (!file) return;

    if (!isValidImage(file)) {
      setError("Please select a valid image file for the replacement background.");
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
    fileInput.clearInput();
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

  // The wait a user pays on this tool runs from the accepted file to the
  // rendered result — the data-url read, the 180 ms debounce, any model load,
  // then the segmentation pass. `isProcessing` starts inside the debounce and
  // ends with the pass, which measured 165 ms of a 407 ms job (reports/80):
  // the rest of the wait showed nothing over the preview the user is watching.
  // A failed or cancelled run cannot leave the surface hanging, so the pending
  // term ends with the result, the error, or the image.
  const isJobRunning =
    isProcessing ||
    modelState.isModelLoading ||
    (imageSrc !== null && result === null && error === null);

  return {
    error,
    comparisonPreview: {
      inputAccept,
      imageInputRef,
      imageFilename,
      imageSrc,
      isJobRunning,
      isModelLoading: modelState.isModelLoading,
      originalCanvasRef,
      resultCanvasRef,
      onFileSelect: fileInput.selectFile,
      onImageInputChange: fileInput.onInputChange,
      onOpenImagePicker: fileInput.open,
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
