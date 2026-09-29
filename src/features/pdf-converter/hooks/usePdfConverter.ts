import { openFilePicker } from "../../../shared/lib/filePicker.js";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  getImageAcceptAttribute,
  validateImageFiles,
} from "../../../shared/lib/fileValidation.js";
import {
  BACKGROUND_OPTIONS,
  buildPdfExportMetadata,
  convertImagesToPdf,
  createPdfImageEntries,
  DEFAULT_PDF_SETTINGS,
  ensurePdfFilename,
  generatePdfPreviews,
  LAYOUT_OPTIONS,
  ORIENTATION_OPTIONS,
  PAGE_SIZE_OPTIONS,
  type PdfImageEntry,
  type PdfSettings,
} from "../lib/index.js";

export type PdfConverterViewModel = ReturnType<typeof usePdfConverter>;
export type PdfExportCardProps = PdfConverterViewModel["exportCard"];
export type PdfPreviewCardProps = PdfConverterViewModel["previewCard"];
export type PdfSettingsCardProps = PdfConverterViewModel["settingsCard"];

export default function usePdfConverter() {
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [images, setImages] = useState<PdfImageEntry[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [previewUrls, setPreviewUrls] = useState<string[]>([]);
  const [settings, setSettings] = useState<PdfSettings>(DEFAULT_PDF_SETTINGS);
  const exportInFlightRef = useRef(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!images.length) {
      setPreviewUrls([]);
      return;
    }

    const previews = generatePdfPreviews(images, settings);
    setPreviewUrls(previews);
  }, [images, settings]);

  const exportMetadata = useMemo(
    () => buildPdfExportMetadata({ images, settings }),
    [images, settings],
  );

  const handleFilesSelect = async (
    files: FileList | File[] | null | undefined,
  ): Promise<void> => {
    if (!files?.length) {
      return;
    }

    const validation = validateImageFiles(files);

    if (!validation.valid) {
      setError(validation.errors.join(" "));
      return;
    }

    setError(null);

    try {
      const nextImages = await createPdfImageEntries(Array.from(files));
      setImages((currentImages) => [...currentImages, ...nextImages]);
    } catch (loadingError) {
      console.error(loadingError);
      setError("Failed to load one or more images. Please try again.");
    }
  };

  const updateSetting = <K extends keyof PdfSettings>(
    key: K,
    value: PdfSettings[K],
  ): void => {
    setSettings((currentSettings) =>
      // The computed-key spread widens to `PdfSettings & { [x: string]: … }`,
      // so the erased `as PdfSettings` restores the intended single-key update.
      ({ ...currentSettings, [key]: value }) as PdfSettings,
    );
  };

  const rotateImage = (id: number): void => {
    setImages((currentImages) =>
      currentImages.map((image) =>
        image.id === id
          ? { ...image, rotation: (image.rotation + 90) % 360 }
          : image,
      ),
    );
  };

  const removeImage = (id: number): void => {
    setImages((currentImages) =>
      currentImages.filter((image) => image.id !== id),
    );
  };

  const clearImages = (): void => {
    setImages([]);
    setDraggedIndex(null);

    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const handleExport = async (): Promise<void> => {
    // `isProcessing` cannot guard this on its own: a second click that lands
    // before React commits the state change runs in the same render closure,
    // sees false, and starts a second document. Measured — two clicks in one
    // task produced two PDFs 1 ms apart. A ref flips synchronously, inside the
    // first handler.
    if (!images.length || exportInFlightRef.current) {
      return;
    }

    exportInFlightRef.current = true;
    setIsProcessing(true);
    setError(null);

    try {
      const pdfBlob = await convertImagesToPdf(images, settings);
      const url = URL.createObjectURL(pdfBlob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = ensurePdfFilename(settings.filename);
      anchor.click();
      URL.revokeObjectURL(url);
    } catch (processingError) {
      console.error(processingError);
      setError("Failed to generate PDF. Please try again.");
    } finally {
      exportInFlightRef.current = false;
      setIsProcessing(false);
    }
  };

  return {
    error,
    exportCard: {
      disabled: !images.length || isProcessing,
      exportMetadata,
      hasImages: images.length > 0,
      isProcessing,
      onExport: handleExport,
    },
    previewCard: {
      draggedIndex,
      fileInputRef,
      hasImages: images.length > 0,
      images,
      inputAccept: getImageAcceptAttribute(),
      isDragging,
      isProcessing,
      onAddImages: (): void => openFilePicker(fileInputRef.current),
      onClearAll: clearImages,
      onDragEnd: (): void => setDraggedIndex(null),
      onDragEnterPage: (index: number): void => {
        if (draggedIndex === null || draggedIndex === index) {
          return;
        }

        setImages((currentImages) => {
          const nextImages = [...currentImages];
          const [draggedItem] = nextImages.splice(draggedIndex, 1);
          // draggedIndex is guaranteed in range by the guard above, so
          // draggedItem is defined (noUncheckedIndexedAccess cannot see it).
          nextImages.splice(index, 0, draggedItem as PdfImageEntry);
          return nextImages;
        });
        setDraggedIndex(index);
      },
      onDragLeave: (event: React.DragEvent): void => {
        event.preventDefault();
        setIsDragging(false);
      },
      onDragOver: (event: React.DragEvent): void => {
        event.preventDefault();
        setIsDragging(true);
      },
      onDrop: (event: React.DragEvent): void => {
        event.preventDefault();
        setIsDragging(false);
        handleFilesSelect(event.dataTransfer.files);
      },
      onFilesInputChange: (event: React.ChangeEvent<HTMLInputElement>): void => {
        handleFilesSelect(event.target.files);
        event.target.value = "";
      },
      onRemoveImage: removeImage,
      onRotateImage: rotateImage,
      onStartDragPage: (index: number): void => setDraggedIndex(index),
      previewUrls,
      queueCount: images.length,
    },
    settingsCard: {
      backgroundColor: settings.backgroundColor,
      backgroundOptions: BACKGROUND_OPTIONS,
      filename: settings.filename,
      layout: settings.layout,
      layoutOptions: LAYOUT_OPTIONS,
      margin: settings.margin,
      onUpdateSetting: updateSetting,
      orientation: settings.orientation,
      orientationOptions: ORIENTATION_OPTIONS,
      pageSize: settings.pageSize,
      pageSizeOptions: PAGE_SIZE_OPTIONS,
    },
  };
}
