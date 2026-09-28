import { useMemo, useState } from "react";
import {
  DEFAULT_EMOJI_MOSAIC_SETTINGS,
  EMOJI_BACKGROUND_OPTIONS,
  EMOJI_EXPORT_FORMATS,
  EMOJI_MATCH_MODE_OPTIONS,
  EMOJI_PREVIEW_MODE_OPTIONS,
  resolveBackgroundValue,
  type EmojiSettings,
} from "../lib/index.js";
import { getImageAcceptAttribute } from "../../../shared/lib/fileValidation.js";
import useImageFileInput from "../../../shared/hooks/useImageFileInput.js";
import useEmojiMosaicExport from "./useEmojiMosaicExport.js";
import useEmojiPalette from "./useEmojiPalette.js";
import useEmojiPreviewMode from "./useEmojiPreviewMode.js";
import useEmojiRenderer from "./useEmojiRenderer.js";

export type EmojiMosaicViewModel = ReturnType<typeof useImageToEmojiMosaic>;
export type EmojiExportCardProps = EmojiMosaicViewModel["exportCard"];
export type EmojiPreviewCardProps = EmojiMosaicViewModel["previewCard"];
export type EmojiSettingsCardProps = EmojiMosaicViewModel["settingsCard"];

export default function useImageToEmojiMosaic() {
  const [imageSrc, setImageSrc] = useState<string | null>(null);
  const [imageFilename, setImageFilename] = useState("");
  const [settings, setSettings] = useState<EmojiSettings>(
    DEFAULT_EMOJI_MOSAIC_SETTINGS,
  );
  const [fileError, setFileError] = useState<string | null>(null);

  const { previewMode, setPreviewMode } = useEmojiPreviewMode("mosaic");
  const { presetOptions } = useEmojiPalette();
  const backgroundValue = useMemo(
    () => resolveBackgroundValue(settings),
    [settings],
  );
  const renderer = useEmojiRenderer({ imageSrc, settings, backgroundValue });
  const exportActions = useEmojiMosaicExport({
    backgroundValue,
    mosaic: renderer.mosaic,
    onError: renderer.setError,
    settings,
  });

  const error = fileError || renderer.error;

  const updateSetting = <K extends keyof EmojiSettings>(
    key: K,
    value: EmojiSettings[K],
  ): void => {
    setSettings((current) =>
      // The computed-key spread widens to `EmojiSettings & { [x: string]: … }`,
      // so the erased `as EmojiSettings` restores the single-key update.
      ({ ...current, [key]: value }) as EmojiSettings,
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
    if (!renderer.mosaic) {
      return [
        ["Grid", "-"],
        ["Emoji Count", "-"],
        ["Dataset", "-"],
        ["Background", settings.background],
      ];
    }

    return [
      ["Grid", `${renderer.mosaic.columns} x ${renderer.mosaic.rowCount}`],
      ["Emoji Count", renderer.mosaic.emojiCount ?? "-"],
      ["Dataset", renderer.mosaic.datasetSize ?? "-"],
      ["Background", backgroundValue],
    ];
  }, [backgroundValue, renderer.mosaic, settings.background]);

  return {
    error,
    exportCard: {
      copyState: exportActions.copyState,
      exportFormats: EMOJI_EXPORT_FORMATS,
      exportMetadata,
      exportingFormats: exportActions.exportingFormats,
      hasMosaic: Boolean(renderer.mosaic),
      onCopyText: exportActions.copyText,
      onDownloadImage: exportActions.downloadImage,
      onDownloadJson: exportActions.downloadJson,
      onDownloadTxt: exportActions.downloadTxt,
    },
    previewCard: {
      background: backgroundValue,
      fileInputRef: fileInput.inputRef,
      hasImage: Boolean(imageSrc),
      imageFilename,
      imageSrc,
      inputAccept: getImageAcceptAttribute(),
      isProcessing: renderer.isProcessing,
      mosaic: renderer.mosaic,
      onFileSelect: fileInput.selectFile,
      onImageInputChange: fileInput.onInputChange,
      onOpenImagePicker: fileInput.open,
      onPreviewModeChange: setPreviewMode,
      onRemoveImage: removeImage,
      previewCanvas: renderer.previewCanvas,
      previewMode,
      previewModeOptions: EMOJI_PREVIEW_MODE_OPTIONS,
    },
    settingsCard: {
      liveGridSummary: renderer.mosaic
        ? `${renderer.mosaic.columns} x ${renderer.mosaic.rowCount}`
        : `${settings.columns} x ${settings.preserveAspectRatio ? "auto" : settings.rows}`,
      liveEmojiCount: renderer.mosaic?.emojiCount || null,
      backgroundOptions: EMOJI_BACKGROUND_OPTIONS,
      matchModeOptions: EMOJI_MATCH_MODE_OPTIONS,
      presetOptions,
      settings,
      onUpdateSetting: updateSetting,
    },
  };
}
