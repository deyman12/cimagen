import { useEffect, useState } from "react";
import {
  generateAppIcons,
  generatePreviewIcons,
  type AppIconBadge,
  type AppIconPreviewIcons,
} from "../lib/appIconGenerator.js";
import { getImageAcceptAttribute } from "../../../shared/lib/fileValidation.js";
import useImageFileInput from "../../../shared/hooks/useImageFileInput.js";
import useExportSingleFlight from "../../../shared/hooks/useExportSingleFlight.js";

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
  const [appName, setAppName] = useState("");
  const [badgeEnabled, setBadgeEnabled] = useState(false);
  const [badgeText, setBadgeText] = useState("NEW");
  const [badgeColor, setBadgeColor] = useState("#ff0000");
  const [previewIcons, setPreviewIcons] =
    useState<AppIconPreviewIcons | null>(null);
  const flight = useExportSingleFlight();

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

  const fileInput = useImageFileInput({
    onError: setError,
    onFileAccepted: (file) => setImageFilename(file.name),
    onImage: (_file, src) => {
      const img = new Image();
      img.onload = () => {
        // NOTE (behavior freeze): the 2D context was dereferenced without a
        // null check in the original (a null context threw a TypeError there);
        // the `!` below preserves that instead of adding an error branch.
        setImageSrc(src || null);

        const canvas = document.createElement("canvas");
        canvas.width = img.width;
        canvas.height = img.height;
        const context = canvas.getContext("2d")!;
        context.drawImage(img, 0, 0);
        setSourceCanvas(canvas);
      };
      img.src = src ?? "";
    },
  });

  const removeImage = (): void => {
    setImageSrc(null);
    setImageFilename("");
    setSourceCanvas(null);
    setPreviewIcons(null);
    setError(null);

    fileInput.clearInput();
  };

  const handleExport = async (): Promise<void> => {
    if (!sourceCanvas || isProcessing) return;
    // A second click inside the same task reads `isProcessing === false` and
    // starts a second full icon-set generation (2.7 s measured for the ZIP)
    // (B13).
    if (!flight.tryBegin()) return;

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
        appName,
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
      flight.end();
      setIsProcessing(false);
    }
  };

  return {
    exportCard: {
      disabled: !sourceCanvas,
      exportMetadata: [
        ["Android", androidName],
        ["App", appName.trim() || "-"],
        ["Badge", badgeEnabled ? badgeText : "Off"],
        ["Background", backgroundColor],
      ] as Array<[string, string]>,
      isProcessing,
      onExport: handleExport,
    },
    pageState: { error },
    previewCard: {
      appName,
      fileInputRef: fileInput.inputRef,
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
        fileInput.selectFile(event.dataTransfer.files?.[0] || null);
      },
      onImageInputChange: fileInput.onInputChange,
      onOpenImagePicker: fileInput.open,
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
