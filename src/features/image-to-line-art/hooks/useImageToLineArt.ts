import { useMemo, useRef, useState } from "react";
import type { ChangeEvent } from "react";
import {
  DEFAULT_LINE_ART_SETTINGS,
  LINE_ART_BACKGROUND_OPTIONS,
  LINE_ART_EXPORT_FORMATS,
  LINE_ART_MODE_OPTIONS,
  LINE_ART_OUTPUT_SCALE_OPTIONS,
  LINE_ART_QUICK_MODES,
  LINE_ART_THICKNESS_OPTIONS,
  resolveBackgroundValue,
  type LineArtSettings,
} from "../lib/index.js";
import {
  getImageAcceptAttribute,
  isValidImage,
  isValidSize,
} from "../../../shared/lib/fileValidation.js";
import useLineArtExport from "./useLineArtExport.js";
import useLineArtPreview from "./useLineArtPreview.js";
import useLineArtQuickModes from "./useLineArtQuickModes.js";

function openFilePicker(input: HTMLInputElement | null): void {
  if (!input) return;

  if (typeof input.showPicker === "function") {
    try {
      input.showPicker();
      return;
    } catch {
      // Fall through to click.
    }
  }

  input.click();
}

/** Loose settings updater: each key carries its own value type. */
export type LineArtSettingUpdater = <K extends keyof LineArtSettings>(
  key: K,
  value: LineArtSettings[K],
) => void;

export type LineArtViewModel = ReturnType<typeof useImageToLineArt>;
export type LineArtExportCardProps = LineArtViewModel["exportCard"];
export type LineArtPreviewCardProps = LineArtViewModel["previewCard"];
export type LineArtSettingsCardProps = LineArtViewModel["settingsCard"];

export default function useImageToLineArt() {
  const [imageSrc, setImageSrc] = useState<string | null>(null);
  const [imageFilename, setImageFilename] = useState("");
  const [settings, setSettings] = useState<LineArtSettings>(
    DEFAULT_LINE_ART_SETTINGS,
  );
  const [fileError, setFileError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const backgroundValue = useMemo(
    () => resolveBackgroundValue(settings),
    [settings],
  );
  const preview = useLineArtPreview({ backgroundValue, imageSrc, settings });
  const quickModes = useLineArtQuickModes(setSettings);
  const exportActions = useLineArtExport({
    backgroundValue,
    imageSrc,
    onError: preview.setError,
    settings,
  });

  const error = fileError || preview.error;

  const handleFileSelect = (file: File | null): void => {
    if (!file) {
      return;
    }

    if (!isValidImage(file)) {
      setFileError("Please select a valid image file (PNG, JPG, or WEBP).");
      return;
    }

    if (!isValidSize(file, 20)) {
      setFileError("Image is too large. Please use an image under 20MB.");
      return;
    }

    setFileError(null);
    preview.setError(null);
    setImageFilename(file.name);
    const reader = new FileReader();
    reader.onload = (event) => {
      const result = event.target?.result;
      // Behavior freeze: original used `event.target?.result || null`; readAsDataURL
      // yields a data-URL string, so coerce non-string/empty values to null.
      setImageSrc(typeof result === "string" && result ? result : null);
    };
    reader.onerror = () =>
      setFileError("Failed to read the file. Please try again.");
    reader.readAsDataURL(file);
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
    setFileError(null);
    preview.setError(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const exportMetadata = useMemo<Array<[string, string]>>(() => {
    const lineArt = preview.lineArtResult;
    if (!lineArt) {
      return [
        ["Preview", "-"],
        ["Coverage", "-"],
        ["Mode", settings.mode],
        ["Scale", `${settings.outputScale}x`],
      ];
    }

    return [
      ["Preview", `${lineArt.width} x ${lineArt.height}`],
      ["Coverage", `${(lineArt.coverage * 100).toFixed(1)}%`],
      ["Mode", settings.mode],
      ["Scale", `${settings.outputScale}x`],
    ];
  }, [preview.lineArtResult, settings.mode, settings.outputScale]);

  return {
    error,
    exportCard: {
      exportFormats: LINE_ART_EXPORT_FORMATS,
      exportMetadata,
      exportingFormats: exportActions.exportingFormats,
      hasImage: Boolean(imageSrc),
      onExport: exportActions.exportLineArt,
    },
    previewCard: {
      background: backgroundValue,
      comparisonSlider: preview.comparisonSlider,
      // NOTE (behavior freeze): original used `|| null`, so a genuine 0% coverage
      // is reported as null (toolbar/settings hide the badge). Preserved as-is.
      coverage: preview.lineArtResult?.coverage || null,
      fileInputRef,
      hasImage: Boolean(imageSrc),
      imageFilename,
      imageSrc,
      inputAccept: getImageAcceptAttribute(),
      isProcessing: preview.isProcessing,
      onFileSelect: handleFileSelect,
      onImageInputChange: handleImageInputChange,
      onOpenImagePicker: () => openFilePicker(fileInputRef.current),
      onRemoveImage: removeImage,
      originalCanvasRef: preview.originalCanvasRef,
      processedCanvasRef: preview.processedCanvasRef,
    },
    settingsCard: {
      edgeCoverage: preview.lineArtResult?.coverage || null,
      activeQuickMode: quickModes.activeQuickMode,
      backgroundOptions: LINE_ART_BACKGROUND_OPTIONS,
      modeOptions: LINE_ART_MODE_OPTIONS,
      outputScaleOptions: LINE_ART_OUTPUT_SCALE_OPTIONS,
      quickModes: LINE_ART_QUICK_MODES,
      settings,
      thicknessOptions: LINE_ART_THICKNESS_OPTIONS,
      onApplyQuickMode: quickModes.applyQuickMode,
      onUpdateSetting: quickModes.updateSetting,
    },
  };
}
