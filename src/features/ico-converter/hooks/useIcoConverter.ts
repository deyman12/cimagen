import { useMemo, useRef, useState } from "react";
import { convertToIco } from "../lib/icoConverter.js";
import { getImageAcceptAttribute } from "../../../shared/lib/fileValidation.js";
import useImageFileInput from "../../../shared/hooks/useImageFileInput.js";

export type IcoConverterViewModel = ReturnType<typeof useIcoConverter>;
export type IcoPreviewCardProps = IcoConverterViewModel["previewCard"];
export type IcoSettingsCardProps = IcoConverterViewModel["settingsCard"];
export type IcoExportCardProps = IcoConverterViewModel["exportCard"];

export default function useIcoConverter() {
  const [imageSrc, setImageSrc] = useState<string | null>(null);
  const [imageFilename, setImageFilename] = useState("");
  const [isDragging, setIsDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [croppedCanvas, setCroppedCanvas] =
    useState<HTMLCanvasElement | null>(null);
  const [selectedSizes, setSelectedSizes] = useState<number[]>([
    16, 32, 48, 64, 128, 256,
  ]);
  const imageRef = useRef<HTMLImageElement | null>(null);
  const exportInFlightRef = useRef(false);

  const availableSizes: number[] = [16, 32, 48, 64, 128, 256];

  const performCrop = (x: number, y: number, size: number): void => {
    if (!imageRef.current) return;
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    // The original JS dereferenced ctx without a null check; `!` preserves the
    // same runtime failure mode (throw) instead of silently skipping the crop.
    const ctx = canvas.getContext("2d")!;
    ctx.drawImage(imageRef.current, x, y, size, size, 0, 0, size, size);
    setCroppedCanvas(canvas);
  };

  const initializeCrop = (): void => {
    if (!imageRef.current) return;
    const img = imageRef.current;
    const size = Math.min(img.naturalWidth, img.naturalHeight);
    const x = (img.naturalWidth - size) / 2;
    const y = (img.naturalHeight - size) / 2;
    performCrop(x, y, size);
  };

  const fileInput = useImageFileInput({
    onError: setError,
    onFileAccepted: (file) => setImageFilename(file.name),
    invalidMessage:
      "Please select a valid image file (JPEG, PNG, WebP, GIF, BMP, or SVG).",
    onImage: (_file, src) => {
      // readAsDataURL only ever yields a string; the falsy `|| null` of the
      // original is kept for empty results.
      setImageSrc(src || null);
    },
  });

  const removeImage = (): void => {
    setImageSrc(null);
    setImageFilename("");
    setCroppedCanvas(null);
    setError(null);
    fileInput.clearInput();
  };

  const toggleSize = (size: number): void => {
    setSelectedSizes((prev) =>
      prev.includes(size)
        ? prev.filter((value) => value !== size)
        : [...prev, size].sort((a, b) => a - b),
    );
  };

  const handleExport = async (): Promise<void> => {
    // `isProcessing` cannot guard this: a second click that lands before React
    // commits the state change runs in the same render closure, sees false, and
    // starts a second pipeline. Measured at a3be5b1 — two interleaved loops of
    // the 6-size set produced 10 downloads and no 256x256 file, identically on
    // three runs. A ref flips synchronously, inside the first handler.
    if (!croppedCanvas || selectedSizes.length === 0 || exportInFlightRef.current)
      return;
    exportInFlightRef.current = true;
    setIsProcessing(true);
    setError(null);
    try {
      const baseFilename = imageFilename.replace(/\.[^/.]+$/, "");
      for (const size of selectedSizes) {
        const icoBlob = await convertToIco(croppedCanvas, [size]);
        const url = URL.createObjectURL(icoBlob);
        const anchor = document.createElement("a");
        anchor.href = url;
        anchor.download = `${baseFilename}_${size}x${size}.ico`;
        anchor.click();
        URL.revokeObjectURL(url);
        await new Promise((resolve) => setTimeout(resolve, 80));
      }
    } catch (exportError) {
      console.error(exportError);
      setError("Failed to convert image. Please try again.");
    } finally {
      exportInFlightRef.current = false;
      setIsProcessing(false);
    }
  };

  const exportMetadata = useMemo<Array<[string, string | number]>>(
    () => [
      ["Source", imageFilename || "-"],
      [
        "Crop",
        croppedCanvas
          ? `${croppedCanvas.width} x ${croppedCanvas.height}`
          : "-",
      ],
      ["Sizes", selectedSizes.length],
      ["Format", "ICO"],
    ],
    [croppedCanvas, imageFilename, selectedSizes.length],
  );

  return {
    exportCard: {
      disabled: !croppedCanvas || selectedSizes.length === 0,
      exportMetadata,
      isProcessing,
      onExport: handleExport,
    },
    pageState: { error },
    previewCard: {
      croppedCanvas,
      fileInputRef: fileInput.inputRef,
      hasImage: Boolean(imageSrc),
      imageFilename,
      imageRef,
      imageSrc,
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
      onImageLoad: initializeCrop,
      onOpenImagePicker: fileInput.open,
      onRemoveImage: removeImage,
      selectedSizes,
    },
    settingsCard: {
      availableSizes,
      selectedSizes,
      toggleSize,
    },
  };
}
