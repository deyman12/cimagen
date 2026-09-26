import { useEffect, useRef, useState } from "react";
import {
  generateAppIcons,
  generatePreviewIcons,
  type AppIconBadge,
  type AppIconPreviewIcons,
} from "../lib/appIconGenerator.js";
import {
  getImageAcceptAttribute,
  isValidImage,
  isValidSize,
} from "../../../shared/lib/fileValidation.js";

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

export type AppIconGeneratorViewModel = ReturnType<typeof useAppIconGenerator>;
export type AppIconPreviewCardProps =
  AppIconGeneratorViewModel["previewCard"];
export type AppIconSettingsCardProps =
  AppIconGeneratorViewModel["settingsCard"];
export type AppIconExportCardProps = AppIconGeneratorViewModel["exportCard"];

export default function useAppIconGenerator() {
  const [imageSrc, setImageSrc] = useState<string | null>(null);
  const [imageFilename, setImageFilename] = useState("");
  const [isDragging, setIsDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [sourceCanvas, setSourceCanvas] =
    useState<HTMLCanvasElement | null>(null);
  const [zoom, setZoom] = useState(1.0);
  const [backgroundColor, setBackgroundColor] = useState("#ffffff");
  const [androidName, setAndroidName] = useState("ic_launcher");
  const [appName, setAppName] = useState("[App Name]");
  const [badgeEnabled, setBadgeEnabled] = useState(false);
  const [badgeText, setBadgeText] = useState("NEW");
  const [badgeColor, setBadgeColor] = useState("#ff0000");
  const [previewIcons, setPreviewIcons] =
    useState<AppIconPreviewIcons | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!sourceCanvas) {
      setPreviewIcons(null);
      return;
    }

    const badge: AppIconBadge | null = badgeEnabled
      ? { enabled: true, text: badgeText, color: badgeColor }
      : null;

    setPreviewIcons(
      generatePreviewIcons(sourceCanvas, zoom, backgroundColor, badge),
    );
  }, [
    sourceCanvas,
    zoom,
    backgroundColor,
    badgeEnabled,
    badgeText,
    badgeColor,
  ]);

  const handleFileSelect = (file: File | null): void => {
    if (!file) return;

    if (!isValidImage(file)) {
      setError("Please select a valid image file (PNG, JPG, or WEBP).");
      return;
    }

    if (!isValidSize(file, 20)) {
      setError("Image is too large. Please use an image under 20MB.");
      return;
    }

    setError(null);
    setImageFilename(file.name);

    const reader = new FileReader();
    reader.onload = (event) => {
      const result =
        typeof event.target?.result === "string" ? event.target.result : "";
      const img = new Image();

      img.onload = () => {
        // NOTE (behavior freeze): readAsDataURL always yields a string, so
        // `result` matches the original `event.target?.result` reads, and the
        // 2D context was dereferenced without a null check in the original
        // (a null context threw a TypeError there); the `!` below preserves
        // that instead of adding an error branch.
        setImageSrc(result || null);

        const canvas = document.createElement("canvas");
        canvas.width = img.width;
        canvas.height = img.height;
        const context = canvas.getContext("2d")!;
        context.drawImage(img, 0, 0);
        setSourceCanvas(canvas);
      };

      img.src = result;
    };
    reader.onerror = () =>
      setError("Failed to read the file. Please try again.");
    reader.readAsDataURL(file);
  };

  const removeImage = (): void => {
    setImageSrc(null);
    setImageFilename("");
    setSourceCanvas(null);
    setPreviewIcons(null);
    setError(null);

    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const handleExport = async (): Promise<void> => {
    if (!sourceCanvas || isProcessing) return;

    setIsProcessing(true);
    setError(null);

    try {
      const badge: AppIconBadge | null = badgeEnabled
        ? { enabled: true, text: badgeText, color: badgeColor }
        : null;
      const zipBlob = await generateAppIcons(sourceCanvas, {
        zoom,
        backgroundColor,
        androidName,
        badge,
      });
      const url = URL.createObjectURL(zipBlob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `app-icons-${Date.now()}.zip`;
      anchor.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      console.error(err);
      setError("Failed to generate icons. Please try again.");
    } finally {
      setIsProcessing(false);
    }
  };

  return {
    exportCard: {
      disabled: !sourceCanvas,
      exportMetadata: [
        ["Android", androidName],
        ["App", appName],
        ["Badge", badgeEnabled ? badgeText : "Off"],
        ["Background", backgroundColor],
      ] as Array<[string, string]>,
      isProcessing,
      onExport: handleExport,
    },
    pageState: { error },
    previewCard: {
      appName,
      fileInputRef,
      hasImage: Boolean(imageSrc),
      imageFilename,
      inputAccept: getImageAcceptAttribute(),
      isDragging,
      onDragLeave: (event: React.DragEvent) => {
        event.preventDefault();
        setIsDragging(false);
      },
      onDragOver: (event: React.DragEvent) => {
        event.preventDefault();
        setIsDragging(true);
      },
      onDrop: (event: React.DragEvent) => {
        event.preventDefault();
        setIsDragging(false);
        handleFileSelect(event.dataTransfer.files?.[0] || null);
      },
      onImageInputChange: (
        event: React.ChangeEvent<HTMLInputElement>,
      ) => {
        handleFileSelect(event.target.files?.[0] || null);
        event.target.value = "";
      },
      onOpenImagePicker: () => openFilePicker(fileInputRef.current),
      onRemoveImage: removeImage,
      previewIcons,
    },
    settingsCard: {
      androidName,
      appName,
      backgroundColor,
      badgeColor,
      badgeEnabled,
      badgeText,
      onAndroidNameChange: setAndroidName,
      onAppNameChange: setAppName,
      onBackgroundColorChange: setBackgroundColor,
      onBadgeColorChange: setBadgeColor,
      onBadgeEnabledChange: setBadgeEnabled,
      onBadgeTextChange: setBadgeText,
      onZoomChange: setZoom,
      zoom,
    },
  };
}
