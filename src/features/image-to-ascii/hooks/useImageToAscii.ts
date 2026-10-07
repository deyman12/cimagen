import { useMemo, useState } from "react";
import {
  ASCII_BACKGROUND_OPTIONS,
  ASCII_EXPORT_FORMATS,
  ASCII_PREVIEW_MODE_OPTIONS,
  getCharsetPresetOptions,
  getTextColorForBackground,
  resolveBackgroundValue,
} from "../lib/index.js";
import { getImageAcceptAttribute } from "../../../shared/lib/fileValidation.js";
import useImageFileInput from "../../../shared/hooks/useImageFileInput.js";
import useAsciiExport from "./useAsciiExport.js";
import useAsciiPreviewMode from "./useAsciiPreviewMode.js";
import useAsciiRenderer from "./useAsciiRenderer.js";
import useAsciiSettings from "./useAsciiSettings.js";

export type ImageToAsciiViewModel = ReturnType<typeof useImageToAscii>;
export type AsciiPreviewCardProps = ImageToAsciiViewModel["previewCard"];
export type AsciiSettingsCardProps = ImageToAsciiViewModel["settingsCard"];
export type AsciiExportCardProps = ImageToAsciiViewModel["exportCard"];

export default function useImageToAscii() {
  const [imageSrc, setImageSrc] = useState<string | null>(null);
  const [imageFilename, setImageFilename] = useState("");
  const [fileError, setFileError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const {
    settings,
    updateCharset,
    updateCharsetPreset,
    updateSetting,
    resetSettings,
    isDirty,
  } = useAsciiSettings();
  const renderer = useAsciiRenderer({ imageSrc, settings });
  const { previewMode, setPreviewMode } = useAsciiPreviewMode("ascii");
  const backgroundValue = useMemo(
    () =>
      resolveBackgroundValue(settings.background, settings.customBackground),
    [settings.background, settings.customBackground],
  );
  const textColor = useMemo(
    () => getTextColorForBackground(backgroundValue),
    [backgroundValue],
  );
  const exportActions = useAsciiExport({
    asciiResult: renderer.asciiResult,
    backgroundValue,
    onError: renderer.setError,
    settings,
    textColor,
  });

  const error = fileError || renderer.error;

  const fileInput = useImageFileInput({
      acceptPaste: true,
    onError: setFileError,
    onFileAccepted: (file) => {
      renderer.setError(null);
      setImageFilename(file.name);
    },
    onImage: (_file, src) => setImageSrc(src),
  });

  const removeImage = (): void => {
    setImageSrc(null);
    setImageFilename("");
    setFileError(null);
    renderer.setError(null);
    fileInput.clearInput();
  };

  return {
    error,
    exportCard: {
      asciiMeta: renderer.asciiMeta,
      copyState: exportActions.copyState,
      exportFormats: ASCII_EXPORT_FORMATS,
      exportingFormats: exportActions.exportingFormats,
      hasResult: Boolean(renderer.asciiResult),
      isProcessing: renderer.isProcessing,
      onCopyText: exportActions.copyText,
      onDownloadImage: exportActions.downloadImage,
      onDownloadText: exportActions.downloadText,
      settings,
    },
    previewCard: {
      asciiMeta: renderer.asciiMeta,
      asciiResult: renderer.asciiResult,
      backgroundValue,
      fileInputRef: fileInput.inputRef,
      hasImage: Boolean(imageSrc),
      imageFilename,
      imageSrc,
      inputAccept: getImageAcceptAttribute(),
      isDragging,
      isProcessing: renderer.isProcessing,
      onDragLeave: () => setIsDragging(false),
      onDragOver: (event: React.DragEvent) => {
        event.preventDefault();
        setIsDragging(true);
      },
      onDrop: (event: React.DragEvent) => {
        event.preventDefault();
        setIsDragging(false);
        fileInput.selectFile(event.dataTransfer.files?.[0] || null);
      },
      onFileSelect: fileInput.selectFile,
      onImageInputChange: fileInput.onInputChange,
      onOpenImagePicker: fileInput.open,
      onPreviewModeChange: setPreviewMode,
      onRemoveImage: removeImage,
      previewMode,
      previewModeOptions: ASCII_PREVIEW_MODE_OPTIONS,
      settings,
      textColor,
    },
    settingsCard: {
      backgroundOptions: ASCII_BACKGROUND_OPTIONS,
      charsetOptions: getCharsetPresetOptions(),
      finalAsciiSize: renderer.asciiMeta
        ? `${renderer.asciiMeta.columns} x ${renderer.asciiMeta.lines}`
        : null,
      settings,
      canResetSettings: isDirty,
      onUpdateCharset: updateCharset,
      onUpdateCharsetPreset: updateCharsetPreset,
      onResetSettings: resetSettings,
      onUpdateSetting: updateSetting,
    },
  };
}
