import { useMemo, useState } from "react";
// NOTE (behavior freeze): the original also imported HIDDEN_INPUT_STYLE but never
// used it in this hook; dropped as a dead import (satisfies noUnusedLocals).
import {
  COLOR_COUNT_OPTIONS,
  OUTPUT_SCALE_OPTIONS,
  PALETTE_PRESET_OPTIONS,
  PIXEL_BACKGROUND_OPTIONS,
  PIXEL_DITHERING_OPTIONS,
  PIXEL_OUTLINE_OPTIONS,
  PIXEL_SIZE_OPTIONS,
  resolveBackgroundValue,
} from "../lib/index.js";
import { getImageAcceptAttribute } from "../../../shared/lib/fileValidation.js";
import useImageFileInput from "../../../shared/hooks/useImageFileInput.js";
import usePixelExport from "./usePixelExport.js";
import usePixelPalette from "./usePixelPalette.js";
import usePixelPreview from "./usePixelPreview.js";
import usePixelSettings from "./usePixelSettings.js";

export type PixelConverterViewModel = ReturnType<typeof useImageToPixel>;
export type PixelPreviewCardProps = PixelConverterViewModel["previewCard"];
export type PixelSettingsCardProps = PixelConverterViewModel["settingsCard"];
export type PixelExportCardProps = PixelConverterViewModel["exportCard"];
export type PixelPaletteCardProps = PixelConverterViewModel["paletteCard"];

export default function useImageToPixel() {
  const [imageSrc, setImageSrc] = useState<string | null>(null);
  const [imageFilename, setImageFilename] = useState("");
  const [fileError, setFileError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const { settings, updateSetting, resetSettings, isDirty } =
    usePixelSettings();
  const backgroundValue = useMemo(
    () =>
      resolveBackgroundValue(settings.background, settings.customBackground),
    [settings.background, settings.customBackground],
  );
  const preview = usePixelPreview({ backgroundValue, imageSrc, settings });
  const exportActions = usePixelExport({
    backgroundValue,
    onError: preview.setError,
    pixelArt: preview.pixelArt,
    settings,
  });
  const paletteCard = usePixelPalette();
  const error = fileError || preview.error;

  // Behavior note: the original was async — validation errors surfaced
  // immediately, while all success-path state (error clears, filename, src)
  // landed only after the read resolved. The callbacks below preserve that:
  // onError forwards failures, and the deferred clears happen in onImage.
  const fileInput = useImageFileInput({
      acceptPaste: true,
    onError: (message) => {
      if (message) {
        setFileError(message);
      }
    },
    onImage: (file, src) => {
      setFileError(null);
      preview.setError(null);
      setImageFilename(file.name);
      setImageSrc(src);
    },
  });

  const removeImage = (): void => {
    setImageSrc(null);
    setImageFilename("");
    setFileError(null);
    preview.setError(null);
    fileInput.clearInput();
  };

  return {
    error,
    exportCard: {
      exportFormats: [
        { id: "png", label: "PNG" },
        { id: "pixel-png", label: "Pixel PNG" },
        { id: "svg", label: "SVG" },
        { id: "json", label: "JSON" },
      ],
      exportingFormats: exportActions.exportingFormats,
      hasPixelArt: Boolean(preview.pixelArt),
      isProcessing: preview.isProcessing,
      metadata: [
        [
          "Pixels",
          preview.pixelArt
            ? `${preview.pixelArt.width} x ${preview.pixelArt.height}`
            : "-",
        ],
        ["Scale", `${settings.outputScale}x`],
        ["Palette", preview.pixelArt?.palette.length || "-"],
        ["Grid", settings.showGrid ? "On" : "Off"],
      ] as Array<[string, string | number]>,
      onExport: exportActions.exportFormat,
    },
    paletteCard: {
      isExpanded: paletteCard.isExpanded,
      palette: preview.pixelArt?.palette || [],
      paletteName: settings.palette,
      toggleExpanded: paletteCard.toggleExpanded,
    },
    previewCard: {
      background: backgroundValue,
      comparisonSlider: preview.comparisonSlider,
      fileInputRef: fileInput.inputRef,
      hasImage: Boolean(imageSrc),
      imageFilename,
      inputAccept: getImageAcceptAttribute(),
      isDragging,
      isProcessing: preview.isProcessing,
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
      onRemoveImage: removeImage,
      originalCanvasRef: preview.originalCanvasRef,
      pixelArt: preview.pixelArt,
      previewMeta: preview.previewMeta,
      processedCanvasRef: preview.processedCanvasRef,
    },
    settingsCard: {
      finalPixelDimensions: preview.pixelArt
        ? `${preview.pixelArt.width} x ${preview.pixelArt.height}`
        : null,
      colorCountOptions: COLOR_COUNT_OPTIONS,
      ditheringOptions: PIXEL_DITHERING_OPTIONS,
      outputScaleOptions: OUTPUT_SCALE_OPTIONS.map((value) => ({
        value,
        label: `${value}x`,
        description: "Export multiplier",
      })),
      paletteOptions: PALETTE_PRESET_OPTIONS,
      pixelSizeOptions: PIXEL_SIZE_OPTIONS,
      backgroundOptions: PIXEL_BACKGROUND_OPTIONS,
      outlineOptions: PIXEL_OUTLINE_OPTIONS,
      settings,
      canResetSettings: isDirty,
      onResetSettings: resetSettings,
      onUpdateSetting: updateSetting,
    },
  };
}
