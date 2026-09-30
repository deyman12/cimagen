import { useMemo, useState } from "react";
import {
  ANSI_BACKGROUND_OPTIONS,
  ANSI_CHARSET_PRESET_OPTIONS,
  ANSI_COLOR_MODE_OPTIONS,
  ANSI_COLUMN_PRESETS,
  ANSI_OUTPUT_FORMAT_OPTIONS,
  ANSI_PREVIEW_MODE_OPTIONS,
  ANSI_RENDER_MODE_OPTIONS,
  DEFAULT_ANSI_SETTINGS,
  getBlockCharacterOptions,
  resolveBackgroundValue,
} from "../lib/index.js";
import type {
  AnsiRenderSettings,
  AnsiSettings,
} from "../lib/ansiConstants.js";
import { getImageAcceptAttribute } from "../../../shared/lib/fileValidation.js";
import useImageFileInput from "../../../shared/hooks/useImageFileInput.js";
import useAnsiExport from "./useAnsiExport.js";
import useAnsiPreviewMode from "./useAnsiPreviewMode.js";
import useAnsiRenderer from "./useAnsiRenderer.js";
import useAnsiTerminalTheme from "./useAnsiTerminalTheme.js";

export type ImageToAnsiArtViewModel = ReturnType<typeof useImageToAnsiArt>;
export type AnsiPreviewCardProps = ImageToAnsiArtViewModel["previewCard"];
export type AnsiExportCardProps = ImageToAnsiArtViewModel["exportCard"];
export type AnsiSettingsCardProps = ImageToAnsiArtViewModel["settingsCard"];

export default function useImageToAnsiArt() {
  const [imageSrc, setImageSrc] = useState<string | null>(null);
  const [imageFilename, setImageFilename] = useState("");
  const [settings, setSettings] = useState<AnsiSettings>(
    DEFAULT_ANSI_SETTINGS,
  );
  const [fileError, setFileError] = useState<string | null>(null);

  const { previewMode, setPreviewMode } = useAnsiPreviewMode("ansi");
  const { terminalTheme } = useAnsiTerminalTheme(settings.terminalTheme);

  const backgroundValue = useMemo(
    () => resolveBackgroundValue(settings),
    [settings],
  );
  const renderSettings = useMemo<AnsiRenderSettings>(
    () => ({
      ...settings,
      background: backgroundValue,
    }),
    [backgroundValue, settings],
  );

  const renderer = useAnsiRenderer({ imageSrc, renderSettings });

  const exportActions = useAnsiExport({
    ansiResult: renderer.ansiResult,
    fontSize: settings.fontSize,
    lineHeight: settings.lineHeight,
    onError: renderer.setError,
    terminalTheme,
  });

  const error = fileError || renderer.error;

  const updateSetting = <K extends keyof AnsiSettings>(
    key: K,
    value: AnsiSettings[K],
  ): void => {
    setSettings((current) =>
      // The computed-key spread widens to `AnsiSettings & { [x: string]: … }`,
      // so the erased `as AnsiSettings` restores the intended single-key update.
      ({ ...current, [key]: value }) as AnsiSettings,
    );
  };

  const fileInput = useImageFileInput({
    onError: setFileError,
    onFileAccepted: (file) => {
      renderer.setError(null);
      setImageFilename(file.name);
    },
    // readAsDataURL always yields a string; the original `|| null` is kept
    // for empty results.
    onImage: (_file, src) => setImageSrc(src || null),
  });

  const removeImage = (): void => {
    setImageSrc(null);
    setImageFilename("");
    setFileError(null);
    renderer.setError(null);
    fileInput.clearInput();
  };

  const exportMetadata = useMemo<Array<[string, string | number]>>(() => {
    if (!renderer.ansiResult) {
      return [
        ["Cells", "-"],
        ["Rows", "-"],
        ["Characters", "-"],
        ["Format", settings.outputFormat],
      ];
    }

    return [
      ["Cells", renderer.ansiResult.columns],
      ["Rows", renderer.ansiResult.rows],
      ["Characters", renderer.ansiResult.characterCount],
      ["Format", settings.outputFormat],
      ["Charset", renderer.ansiResult.charsetPreset],
    ];
  }, [renderer.ansiResult, settings.outputFormat]);

  return {
    error,
    exportCard: {
      ansiResult: renderer.ansiResult,
      copyState: exportActions.copyState,
      exportMetadata,
      onCopyText: exportActions.copyText,
      onDownloadPreviewImage: exportActions.downloadPreviewImage,
      onDownloadText: exportActions.downloadText,
    },
    previewCard: {
      ansiResult: renderer.ansiResult,
      fileInputRef: fileInput.inputRef,
      hasImage: Boolean(imageSrc),
      imageFilename,
      imageSrc,
      inputAccept: getImageAcceptAttribute(),
      isProcessing: renderer.isProcessing,
      onFileSelect: fileInput.selectFile,
      onImageInputChange: fileInput.onInputChange,
      onOpenImagePicker: fileInput.open,
      onPreviewModeChange: setPreviewMode,
      onRemoveImage: removeImage,
      previewMode,
      previewModeOptions: ANSI_PREVIEW_MODE_OPTIONS,
      settings,
      terminalTheme,
    },
    settingsCard: {
      backgroundOptions: ANSI_BACKGROUND_OPTIONS,
      // NOTE (dead props): blockCharacterOptions and columnPresets are
      // forwarded but AnsiSettingsCard ignores them; AnsiRenderControls
      // re-reads both from the lib directly. Preserved for behavior freeze.
      blockCharacterOptions: getBlockCharacterOptions(),
      charsetPresetOptions: ANSI_CHARSET_PRESET_OPTIONS,
      colorModeOptions: ANSI_COLOR_MODE_OPTIONS,
      columnPresets: ANSI_COLUMN_PRESETS,
      outputFormatOptions: ANSI_OUTPUT_FORMAT_OPTIONS,
      renderModeOptions: ANSI_RENDER_MODE_OPTIONS,
      settings,
      onUpdateSetting: updateSetting,
    },
  };
}
