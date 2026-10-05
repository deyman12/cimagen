import { useMemo, useState } from "react";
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
import { getImageAcceptAttribute } from "../../../shared/lib/fileValidation.js";
import useImageFileInput from "../../../shared/hooks/useImageFileInput.js";
import useResettableSettings from "../../../shared/hooks/useResettableSettings.js";
import useLineArtExport from "./useLineArtExport.js";
import useLineArtPreview from "./useLineArtPreview.js";
import useLineArtQuickModes from "./useLineArtQuickModes.js";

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
  const { settings, setSettings, resetSettings, isDirty } =
    useResettableSettings(DEFAULT_LINE_ART_SETTINGS);
  const [fileError, setFileError] = useState<string | null>(null);

  const backgroundValue = useMemo(
    () => resolveBackgroundValue(settings),
    [settings],
  );
  const preview = useLineArtPreview({ backgroundValue, imageSrc, settings });
  const quickModes = useLineArtQuickModes({ setSettings, resetSettings });
  const exportActions = useLineArtExport({
    backgroundValue,
    imageSrc,
    onError: preview.setError,
    settings,
  });

  const error = fileError || preview.error;

  const fileInput = useImageFileInput({
      acceptPaste: true,
    onError: setFileError,
    onFileAccepted: (file) => {
      preview.setError(null);
      setImageFilename(file.name);
    },
    onImage: (_file, src) => {
      // Behavior freeze: original used `event.target?.result || null`; readAsDataURL
      // yields a data-URL string, so coerce non-string/empty values to null.
      setImageSrc(src || null);
    },
  });

  const removeImage = (): void => {
    setImageSrc(null);
    setImageFilename("");
    setFileError(null);
    preview.setError(null);
    fileInput.clearInput();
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
      fileInputRef: fileInput.inputRef,
      hasImage: Boolean(imageSrc),
      imageFilename,
      imageSrc,
      inputAccept: getImageAcceptAttribute(),
      isProcessing: preview.isProcessing,
      onFileSelect: fileInput.selectFile,
      onImageInputChange: fileInput.onInputChange,
      onOpenImagePicker: fileInput.open,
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
      onResetSettings: quickModes.onResetSettings,
      canResetSettings: isDirty,
      onUpdateSetting: quickModes.updateSetting,
    },
  };
}
