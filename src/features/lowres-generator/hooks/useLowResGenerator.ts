import {
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type ReactNode,
} from "react";
import {
  getImageAcceptAttribute,
  isValidImage,
  isValidSize,
} from "../../../shared/lib/fileValidation.js";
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

function openFilePicker(input: HTMLInputElement | null): void {
  if (!input) {
    return;
  }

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
  const fileInputRef = useRef<HTMLInputElement | null>(null);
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

  const handleFileSelect = (file: File | null): void => {
    if (!file) {
      return;
    }

    if (!isValidImage(file)) {
      setFileError(
        "Please select a valid image file (JPEG, PNG, WebP, GIF, BMP, or SVG).",
      );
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
      // Behavior freeze: original used `result || null`; readAsDataURL yields a
      // data-URL string, so coerce non-string/empty values to null.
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
    setFileError(null);
    setImageFilename("");
    setImageSrc(null);
    preview.setError(null);

    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const handleExport = (format: string): void => {
    const canvas = preview.processedCanvas;
    if (!canvas) {
      return;
    }

    const extension = format === "jpg" ? "jpg" : format;
    const mimeType = format === "jpg" ? "image/jpeg" : `image/${format}`;
    const quality = format === "png" ? undefined : 0.92;

    setExportingFormats((currentState) => ({
      ...currentState,
      [format]: true,
    }));

    canvas.toBlob(
      (blob) => {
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
      fileInputRef,
      hasImage,
      hasPreview: hasProcessedPreview,
      imageFilename,
      inputAccept: getImageAcceptAttribute(),
      isProcessing: preview.isProcessing,
      level: settings.level,
      onFileSelect: handleFileSelect,
      onImageInputChange: handleImageInputChange,
      onOpenImagePicker: () => openFilePicker(fileInputRef.current),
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
