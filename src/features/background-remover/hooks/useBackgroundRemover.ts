import { useEffect, useMemo, useRef, useState } from "react";
import {
  BACKGROUND_MODE_OPTIONS,
  DEFAULT_BACKGROUND_REMOVAL_SETTINGS,
  EXPORT_FORMATS,
  PREVIEW_MAX_DIMENSION,
  PREVIEW_SEGMENTATION_DIMENSION,
} from "../lib/backgroundRemovalConstants.js";
import { drawCanvasSurface } from "../../../shared/lib/canvasUtils.js";
import { loadImageElement } from "../lib/backgroundRemovalHelpers.js";
import {
  consumesEdgeTolerance,
  removeBackground,
  type BackgroundRemovalPreview,
} from "../lib/removalPipeline.js";
import useBackgroundRemovalExport from "./useBackgroundRemovalExport.js";
import useBackgroundRemovalModels from "./useBackgroundRemovalModels.js";
import useBeforeAfterSlider from "../../../shared/hooks/useBeforeAfterSlider.js";
import useResettableSettings from "../../../shared/hooks/useResettableSettings.js";
import useImageFileInput from "../../../shared/hooks/useImageFileInput.js";
import { getImageAcceptAttribute } from "../../../shared/lib/fileValidation.js";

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
  const { settings, updateSetting, resetSettings, isDirty } =
    useResettableSettings(DEFAULT_BACKGROUND_REMOVAL_SETTINGS);

  // Two independent instances of the shared single-image chooser (CQ-111,
  // IN-03 item 2b). The replacement background used to hand-roll the same
  // sequence minus the size check; `reports/85 §6` measured the delta and §7
  // ruled it class A, so only its sentence stays local.
  const fileInput = useImageFileInput({
      acceptPaste: true,
    onError: setError,
    onFileAccepted: (file) => setImageFilename(file.name),
    onImage: (_file, src) => setImageSrc(src),
  });
  const backgroundFileInput = useImageFileInput({
    onError: setError,
    onImage: (file, src) => {
      // Name travels with the decoded source, as the clone had it: on a read
      // that fails, both fields keep showing the previous background.
      setBackgroundFilename(file.name);
      setBackgroundImageSrc(src);
    },
    invalidMessage:
      "Please select a valid image file for the replacement background.",
  });
  const imageInputRef = fileInput.inputRef;
  const originalCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const resultCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const modelState = useBackgroundRemovalModels();
  const reportRuntime = modelState.reportRuntime;
  const comparisonSlider = useBeforeAfterSlider(50);

  const { exportingFormats, exportImage } = useBackgroundRemovalExport({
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
        reportRuntime({
          backend: preview.backend,
          note: preview.note,
          modelId: preview.modelId,
        });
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
  }, [
    imageSrc,
    backgroundImageSrc,
    modelState.selectedModel,
    reportRuntime,
    settings,
  ]);

  const inputAccept = getImageAcceptAttribute();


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
    backgroundFileInput.clearInput();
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
    isProcessing || (imageSrc !== null && result === null && error === null);

  return {
    error,
    comparisonPreview: {
      inputAccept,
      imageInputRef,
      imageFilename,
      imageSrc,
      isJobRunning,
      // The stage label needs to know whether a runtime exists yet, and the
      // only honest source for that is the last run's report: the model is no
      // longer prepared on mount (DEC-Q4-1), so a first run is by definition
      // still preparing it.
      isModelLoading: modelState.runtimeInfo === null,
      originalCanvasRef,
      resultCanvasRef,
      onFileSelect: fileInput.selectFile,
      onImageInputChange: fileInput.onInputChange,
      onOpenImagePicker: fileInput.open,
      onRemoveImage: removeImage,
      comparisonSlider,
    },
    settingsPanel: {
      canResetSettings: isDirty,
      onResetSettings: resetSettings,
      backgroundFilename,
      backgroundImageSrc,
      backgroundInputRef: backgroundFileInput.inputRef,
      backgroundModes: BACKGROUND_MODE_OPTIONS,
      exportFormats: EXPORT_FORMATS,
      hasImage: Boolean(imageSrc),
      inputAccept,
      exportingFormats,
      modelState,
      // QB-2: the control only appears on the pipelines that can honour it.
      showsEdgeTolerance:
        !modelState.selectedModel ||
        consumesEdgeTolerance(modelState.selectedModel),
      result,
      resultSummary,
      settings,
      onBackgroundInputChange: backgroundFileInput.onInputChange,
      onClearBackgroundReplacement: clearBackgroundReplacement,
      onExport: exportImage,
      onOpenBackgroundPicker: backgroundFileInput.open,
      onUpdateSetting: updateSetting,
    },
  };
}
