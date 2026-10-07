import { useMemo, useRef, useState } from "react";
import { convertToIco } from "../lib/icoConverter.js";
import { getImageAcceptAttribute } from "../../../shared/lib/fileValidation.js";
import { downloadBlob, stripExtension } from "../../../shared/lib/exportImage.js";
import useExportSingleFlight from "../../../shared/hooks/useExportSingleFlight.js";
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
  const flight = useExportSingleFlight();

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
      acceptPaste: true,
    onError: setError,
    onFileAccepted: (file) => setImageFilename(file.name),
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
    // The guard is the shared single-flight, not `isProcessing`: a second click
    // that lands before React commits the state change runs in the same render
    // closure, sees false, and starts a second pipeline. Measured at a3be5b1,
    // when this export looped one file per size — two interleaved loops of the
    // 6-size set produced 10 downloads and no 256x256 file, identically on three
    // runs. PG-33 folded the loop into one container (`reports/114`), which ends
    // the *partial set* failure but not the duplicate: with the guard disabled
    // the same double click settles at 2 downloads of `text-image.ico`, and the
    // user keeps a copy they did not ask for.
    if (!croppedCanvas || selectedSizes.length === 0) return;
    if (!flight.tryBegin()) return;
    setIsProcessing(true);
    setError(null);
    try {
      const baseFilename = stripExtension(imageFilename);
      // Every selected size is an ICONDIRENTRY in the one file — which is what
      // `.ico` is a container *for*, and what this page's own sentence promises.
      const icoBlob = await convertToIco(croppedCanvas, selectedSizes);
      downloadBlob(icoBlob, `${baseFilename}.ico`);
    } catch (exportError) {
      console.error(exportError);
      setError("Failed to convert image. Please try again.");
    } finally {
      flight.end();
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
