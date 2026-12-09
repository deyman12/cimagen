import { useEffect, useRef, useState } from "react";
import { useBeforeUnload } from "../../../shared/hooks/useBeforeUnload.js";
import { downloadCanvas, stripExtension } from "../../../shared/lib/exportImage.js";
import { loadImageElement } from "../../../shared/lib/canvasUtils.js";
import useExportSingleFlight from "../../../shared/hooks/useExportSingleFlight.js";
import usePerFormatExportFlag from "../../../shared/hooks/usePerFormatExportFlag.js";
import type { ImageFormat } from "../../../shared/lib/exportTypes.js";
import { HEIC_ACCEPT, decodeHeicFile, isHeicFile } from "../lib/heicToJpg.js";

export type HeicToJpgViewModel = ReturnType<typeof useHeicToJpg>;
export type HeicPreviewCardProps = HeicToJpgViewModel["previewCard"];
export type HeicSettingsCardProps = HeicToJpgViewModel["settingsCard"];
export type HeicExportCardProps = HeicToJpgViewModel["exportCard"];

export default function useHeicToJpg() {
  const [fileName, setFileName] = useState("");
  const [previewSrc, setPreviewSrc] = useState<string | null>(null);
  const [imageSize, setImageSize] = useState<{ width: number; height: number } | null>(
    null,
  );
  const [imageCount, setImageCount] = useState(0);
  const [isDecoding, setIsDecoding] = useState(false);
  const [isDirty, setIsDirty] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { exportingFormats, beginExport, endExport } = usePerFormatExportFlag();

  const inputRef = useRef<HTMLInputElement | null>(null);
  const exportCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const imageRef = useRef<HTMLImageElement | null>(null);
  const previewUrlRef = useRef<string | null>(null);
  const flight = useExportSingleFlight();

  useBeforeUnload(isDirty);

  useEffect(
    () => () => {
      if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
    },
    [],
  );

  const clearPhoto = (): void => {
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = null;
    }
    imageRef.current = null;
    setPreviewSrc(null);
    setFileName("");
    setImageSize(null);
    setImageCount(0);
    setError(null);
  };

  const acceptFile = async (file: File | null | undefined): Promise<void> => {
    if (!file) return;
    if (!isHeicFile(file)) {
      setError("Please select a valid HEIC or HEIF file.");
      return;
    }
    clearPhoto();
    setIsDecoding(true);
    setError(null);
    try {
      const { blob, imageCount: count } = await decodeHeicFile(file);
      const url = URL.createObjectURL(blob);
      const image = await loadImageElement(url);
      previewUrlRef.current = url;
      imageRef.current = image;
      setPreviewSrc(url);
      setFileName(file.name);
      setImageSize({ width: image.naturalWidth, height: image.naturalHeight });
      setImageCount(count);
      setIsDirty(true);
    } catch (decodeError) {
      console.error(decodeError);
      setError(
        "That HEIC file could not be decoded. It may be damaged, or use a HEIC variant this decoder does not support.",
      );
    } finally {
      setIsDecoding(false);
    }
  };

  const handleExport = async (format: ImageFormat): Promise<void> => {
    const image = imageRef.current;
    const exportCanvas = exportCanvasRef.current;
    if (!image || exportingFormats[format] || !exportCanvas) return;
    if (!flight.tryBegin(format)) return;
    beginExport(format);
    setError(null);
    try {
      exportCanvas.width = image.naturalWidth;
      exportCanvas.height = image.naturalHeight;
      const context = exportCanvas.getContext("2d");
      if (!context) throw new Error("Unable to acquire 2D canvas context.");
      context.drawImage(image, 0, 0);
      await downloadCanvas(
        exportCanvas,
        stripExtension(fileName) || "photo",
        format,
        format === "webp" ? 0.9 : 0.92,
      );
      setIsDirty(false);
    } catch (exportError) {
      console.error(exportError);
      setError(
        (exportError instanceof Error ? exportError.message : undefined) ||
          `Failed to export ${format.toUpperCase()} image.`,
      );
    } finally {
      flight.end(format);
      endExport(format);
    }
  };

  return {
    exportCard: {
      disabled: !previewSrc || isDecoding,
      exportMetadata: [
        ["File", fileName || "-"],
        [
          "Decoded size",
          imageSize ? `${imageSize.width} × ${imageSize.height}` : "-",
        ],
        ["Images in file", imageCount > 0 ? String(imageCount) : "-"],
      ] as Array<[string, string]>,
      exportingFormats,
      onExport: handleExport,
    },
    hiddenExportCanvasRef: exportCanvasRef,
    pageState: { error },
    previewCard: {
      fileInputRef: inputRef,
      fileName,
      hasPhoto: previewSrc !== null,
      imageCount,
      inputAccept: HEIC_ACCEPT,
      isDecoding,
      onAcceptFile: acceptFile,
      onFileChange: (event: React.ChangeEvent<HTMLInputElement>) => {
        void acceptFile(event.target.files?.[0]);
        event.target.value = "";
      },
      onOpenFilePicker: () => inputRef.current?.click(),
      previewSrc,
    },
    settingsCard: {
      fileName,
      hasPhoto: previewSrc !== null,
      imageCount,
      onClearPhoto: clearPhoto,
    },
  };
}
