import { useCallback, useEffect, useRef, useState } from "react";
import { useEditHistory } from "../../../shared/hooks/useEditHistory.js";
import { useBeforeUnload } from "../../../shared/hooks/useBeforeUnload.js";
import { downloadCanvas } from "../../../shared/lib/exportImage.js";
import { renderWasted } from "../lib/wastedRenderer.js";
import {
  getImageAcceptAttribute,
  isValidImage,
  isValidSize,
} from "../../../shared/lib/fileValidation.js";
import type { ImageFormat } from "../../../shared/lib/exportTypes.js";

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

function getFilename(imageFilename: string): string {
  return `wasted_${(imageFilename || "image").replace(/\.[^/.]+$/, "")}`;
}

export type WastedCreatorViewModel = ReturnType<typeof useWastedCreator>;
export type WastedPreviewCardProps = WastedCreatorViewModel["previewCard"];
export type WastedExportCardProps = WastedCreatorViewModel["exportCard"];
export type WastedHistoryPanelProps = WastedCreatorViewModel["historyPanel"];

export default function useWastedCreator() {
  const [imageSrc, setImageSrc] = useState<string | null>(null);
  const [imageFilename, setImageFilename] = useState("");
  const [isRendering, setIsRendering] = useState(false);
  const [isDirty, setIsDirty] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [exportingFormats, setExportingFormats] = useState<
    Partial<Record<ImageFormat, boolean>>
  >({});
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const exportCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const { history, saveEntry, deleteEntry, clearHistory } =
    useEditHistory("wasted");
  useBeforeUnload(isDirty);

  const renderCanvases = useCallback(async () => {
    const previewCanvas = previewCanvasRef.current;
    const exportCanvas = exportCanvasRef.current;
    if (!imageSrc || !previewCanvas || !exportCanvas) return;

    setIsRendering(true);
    setError(null);

    try {
      const fontPath = `${import.meta.env.BASE_URL}fonts/pricedown-bl.ttf`;
      const canvas = await renderWasted(imageSrc, fontPath);
      [previewCanvas, exportCanvas].forEach((target) => {
        // NOTE (behavior freeze): original JS assumed the 2d context is
        // always available; a null context would have thrown there too.
        const ctx = target.getContext("2d")!;
        target.width = canvas.width;
        target.height = canvas.height;
        ctx.clearRect(0, 0, target.width, target.height);
        ctx.drawImage(canvas, 0, 0);
      });
    } catch (renderError) {
      console.error(renderError);
      // Strict `catch` narrows to unknown; original read `.message ||` on any
      // value, so non-Error rejects (e.g. the loader's ProgressEvent) still
      // fall back to the generic message.
      setError(
        (renderError instanceof Error ? renderError.message : "") ||
          "Failed to generate image. Please try again.",
      );
    } finally {
      setIsRendering(false);
    }
  }, [imageSrc]);

  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    if (!imageSrc) return undefined;
    debounceRef.current = setTimeout(renderCanvases, 200);
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [imageSrc, renderCanvases]);

  useEffect(() => {
    if (imageSrc) {
      setIsDirty(true);
    }
  }, [imageSrc]);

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
      const result = event.target?.result;
      // NOTE: readAsDataURL always yields a string; guard is type-only.
      setImageSrc(typeof result === "string" ? result : null);
    };
    reader.onerror = () =>
      setError("Failed to read the file. Please try again.");
    reader.readAsDataURL(file);
  };

  const removeImage = (): void => {
    setImageSrc(null);
    setImageFilename("");
    setError(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handleExport = async (format: ImageFormat): Promise<void> => {
    const exportCanvas = exportCanvasRef.current;
    if (!imageSrc || exportingFormats[format] || !exportCanvas) return;
    setExportingFormats((current) => ({ ...current, [format]: true }));
    setError(null);
    try {
      await downloadCanvas(
        exportCanvas,
        getFilename(imageFilename),
        format,
        format === "webp" ? 0.9 : 0.92,
      );
      saveEntry(
        { imageFilename },
        exportCanvas.toDataURL("image/webp", 0.2),
      );
      setIsDirty(false);
    } catch (exportError) {
      console.error(exportError);
      // Same strict-catch fallback rationale as renderCanvases above.
      setError(
        (exportError instanceof Error ? exportError.message : "") ||
          `Failed to export ${format.toUpperCase()} image.`,
      );
    } finally {
      setExportingFormats((current) => ({ ...current, [format]: false }));
    }
  };

  return {
    exportCanvasRef,
    exportCard: {
      disabled: !imageSrc,
      exportMetadata: [
        ["Image", imageFilename || "-"],
        ["Overlay", "WASTED"],
        ["Style", "GTA"],
        ["Ready", imageSrc ? "Yes" : "Upload image"],
      ] as Array<[string, string]>,
      exportingFormats,
      onExport: handleExport,
    },
    historyPanel: {
      history,
      onClear: clearHistory,
      onDelete: deleteEntry,
      // NOTE (behavior freeze): restore was a no-op in the original hook;
      // history entries can be viewed/deleted but not re-applied.
      onRestore: () => {},
    },
    pageState: { error },
    previewCard: {
      fileInputRef,
      hasImage: Boolean(imageSrc),
      imageFilename,
      imageSrc,
      inputAccept: getImageAcceptAttribute(),
      isDragging,
      isRendering,
      onImageInputChange: (
        event: React.ChangeEvent<HTMLInputElement>,
      ) => {
        handleFileSelect(event.target.files?.[0] || null);
        event.target.value = "";
      },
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
      onOpenImagePicker: () => openFilePicker(fileInputRef.current),
      onRemoveImage: removeImage,
      previewCanvasRef,
    },
  };
}
