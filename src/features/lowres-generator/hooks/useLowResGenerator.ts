import { useMemo, useState, type ReactNode } from "react";
import { getImageAcceptAttribute } from "../../../shared/lib/fileValidation.js";
import useImageFileInput from "../../../shared/hooks/useImageFileInput.js";
import useExportSingleFlight from "../../../shared/hooks/useExportSingleFlight.js";
import useLowResPreview from "./useLowResPreview.js";

export type LowResSettings = {
  level: number;
  addJpegArtifacts: boolean;
  addBlur: boolean;
  reduceColors: boolean;
};

/** Keys of LowResSettings whose value is a boolean flag. */
export type LowResEffectKey = "addJpegArtifacts" | "addBlur" | "reduceColors";

const DEFAULT_LOW_RES_SETTINGS: LowResSettings = {
  level: 5,
  addJpegArtifacts: true,
  addBlur: true,
  reduceColors: false,
};

const LOW_RES_EXPORT_FORMATS: Array<[string, string]> = [
  ["jpg", "JPG"],
  ["png", "PNG"],
  ["webp", "WEBP"],
];

function getBaseFilename(filename: string): string {
  return filename.replace(/\.[^/.]+$/, "") || "lowres-image";
}

function formatEnabledEffects(settings: LowResSettings): string {
  const labels: string[] = [];

  if (settings.addJpegArtifacts) {
    labels.push("JPEG");
  }

  if (settings.addBlur) {
    labels.push("Blur");
  }

  if (settings.reduceColors) {
    labels.push("Color reduction");
  }

  return labels.length ? labels.join(", ") : "None";
}

/** Loose settings updater kept generic so each key carries its own value type. */
export type LowResSettingUpdater = <K extends keyof LowResSettings>(
  key: K,
  value: LowResSettings[K],
) => void;

export type LowResGeneratorViewModel = ReturnType<typeof useLowResGenerator>;
export type LowResPreviewCardProps = LowResGeneratorViewModel["previewCard"];
export type LowResSettingsCardProps = LowResGeneratorViewModel["settingsCard"];
export type LowResExportCardProps = LowResGeneratorViewModel["exportCard"];

export default function useLowResGenerator() {
  const [exportingFormats, setExportingFormats] = useState<
    Record<string, boolean>
  >({});
  const [fileError, setFileError] = useState<string | null>(null);
  const [imageFilename, setImageFilename] = useState("");
  const [imageSrc, setImageSrc] = useState<string | null>(null);
  const [settings, setSettings] =
    useState<LowResSettings>(DEFAULT_LOW_RES_SETTINGS);
  const flight = useExportSingleFlight();
  const preview = useLowResPreview({ imageSrc, settings });

  const error = fileError || preview.error;
  const hasImage = Boolean(imageSrc);
  const hasProcessedPreview = Boolean(preview.processedCanvas);

  const updateSetting: LowResSettingUpdater = <K extends keyof LowResSettings>(
    key: K,
    value: LowResSettings[K],
  ): void => {
    setSettings(
      (currentSettings) =>
        // Cast needed: computed generic key widens the inferred object literal.
        ({ ...currentSettings, [key]: value }) as LowResSettings,
    );
  };

  const fileInput = useImageFileInput({
    onError: setFileError,
    onFileAccepted: (file) => {
      preview.setError(null);
      setImageFilename(file.name);
    },
    onImage: (_file, src) => setImageSrc(src || null),
    invalidMessage:
      "Please select a valid image file (JPEG, PNG, WebP, GIF, BMP, or SVG).",
  });

  const removeImage = (): void => {
    setFileError(null);
    setImageFilename("");
    setImageSrc(null);
    preview.setError(null);

    fileInput.clearInput();
  };

  const handleExport = (format: string): void => {
    const canvas = preview.processedCanvas;
    if (!canvas) {
      return;
    }

    const extension = format === "jpg" ? "jpg" : format;
    const mimeType = format === "jpg" ? "image/jpeg" : `image/${format}`;
    const quality = format === "png" ? undefined : 0.92;

    // The blob arrives from a `canvas.toBlob` callback, so `exportingFormats`
    // cannot reject the click that lands in the same task (B13).
    if (!flight.tryBegin(format)) return;

    setExportingFormats((currentState) => ({
      ...currentState,
      [format]: true,
    }));

    canvas.toBlob(
      (blob) => {
        flight.end(format);
        if (!blob) {
          setFileError("Failed to export image. Please try again.");
          setExportingFormats((currentState) => ({
            ...currentState,
            [format]: false,
          }));
          return;
        }

        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = `lowres-${getBaseFilename(imageFilename)}.${extension}`;
        link.click();
        URL.revokeObjectURL(url);

        setExportingFormats((currentState) => ({
          ...currentState,
          [format]: false,
        }));
      },
      mimeType,
      quality,
    );
  };

  const exportMetadata = useMemo<Array<[string, ReactNode]>>(() => {
    return [
      [
        "Status",
        !hasImage
          ? "Waiting"
          : preview.isProcessing
            ? "Processing"
            : hasProcessedPreview
              ? "Ready"
              : "Pending",
      ],
      [
        "Output",
        preview.previewDimensions
          ? `${preview.previewDimensions.width} x ${preview.previewDimensions.height}`
          : "-",
      ],
      ["Level", settings.level],
      ["Effects", formatEnabledEffects(settings)],
    ];
  }, [
    hasImage,
    hasProcessedPreview,
    preview.isProcessing,
    preview.previewDimensions,
    settings,
  ]);

  return {
    error,
    exportCard: {
      disabled: !hasImage || !hasProcessedPreview || preview.isProcessing,
      exportFormats: LOW_RES_EXPORT_FORMATS,
      exportMetadata,
      exportingFormats,
      hasImage,
      hasPreview: hasProcessedPreview,
      isProcessing: preview.isProcessing,
      onExport: handleExport,
    },
    previewCard: {
      comparisonSlider: preview.comparisonSlider,
      fileInputRef: fileInput.inputRef,
      hasImage,
      hasPreview: hasProcessedPreview,
      imageFilename,
      inputAccept: getImageAcceptAttribute(),
      isProcessing: preview.isProcessing,
      level: settings.level,
      onFileSelect: fileInput.selectFile,
      onImageInputChange: fileInput.onInputChange,
      onOpenImagePicker: fileInput.open,
      onRemoveImage: removeImage,
      originalCanvasRef: preview.originalCanvasRef,
      processedCanvasRef: preview.processedCanvasRef,
    },
    settingsCard: {
      previewDimensions: preview.previewDimensions,
      settings,
      onUpdateSetting: updateSetting,
    },
  };
}
