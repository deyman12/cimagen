import { useCallback, useEffect, useRef, useState } from "react";
import { useEditHistory } from "../../../shared/hooks/useEditHistory.js";
import { useBeforeUnload } from "../../../shared/hooks/useBeforeUnload.js";
import useImageFileInput from "../../../shared/hooks/useImageFileInput.js";
import { downloadCanvas, stripExtension } from "../../../shared/lib/exportImage.js";
import type { RenderTicket } from "../../../shared/lib/canvasUtils.js";
import useExportSingleFlight from "../../../shared/hooks/useExportSingleFlight.js";
import usePerFormatExportFlag from "../../../shared/hooks/usePerFormatExportFlag.js";
import { renderWasted } from "../lib/wastedRenderer.js";
import { getImageAcceptAttribute } from "../../../shared/lib/fileValidation.js";
import type { ImageFormat } from "../../../shared/lib/exportTypes.js";

function getFilename(imageFilename: string): string {
  return `wasted_${stripExtension(imageFilename || "image")}`;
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
  const {
    exportingFormats,
    beginExport,
    endExport,
  } = usePerFormatExportFlag<ImageFormat>();
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const exportCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const { history, saveEntry, deleteEntry, clearHistory, storageWarning } =
    useEditHistory("wasted");
  useBeforeUnload(isDirty);

  const renderCanvases = useCallback(async (ticket: RenderTicket) => {
    const previewCanvas = previewCanvasRef.current;
    const exportCanvas = exportCanvasRef.current;
    if (!imageSrc || !previewCanvas || !exportCanvas) {
      if (ticket.active) setIsRendering(false);
      return;
    }

    setError(null);

    try {
      const fontPath = `${import.meta.env.BASE_URL}fonts/pricedown-bl.ttf`;
      const canvas = await renderWasted(imageSrc, fontPath);
      // Dropped after the decode rather than before it: this is the window where
      // the user can already have uploaded a newer image, and its pixels would
      // otherwise land on top of the frame they are waiting for (PG-35).
      if (!ticket.active) return;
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
      if (ticket.active) setIsRendering(false);
    }
  }, [imageSrc]);

  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    if (!imageSrc) {
      setIsRendering(false);
      return undefined;
    }

    // The export card waits on this flag, so it covers the debounce window too:
    // a button that enables on a canvas still holding the previous upload is how
    // an 840×566 image exported as the square's 1000×1000 (PG-35).
    setIsRendering(true);
    const ticket: RenderTicket = { active: true };
    debounceRef.current = setTimeout(() => {
      void renderCanvases(ticket);
    }, 200);
    return () => {
      ticket.active = false;
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [imageSrc, renderCanvases]);

  useEffect(() => {
    if (imageSrc) {
      setIsDirty(true);
    }
  }, [imageSrc]);

  const fileInput = useImageFileInput({
      acceptPaste: true,
    onError: setError,
    onFileAccepted: (file) => setImageFilename(file.name),
    onImage: (_file, src) => setImageSrc(src),
  });
  const fileInputRef = fileInput.inputRef;

  const removeImage = (): void => {
    setImageSrc(null);
    setImageFilename("");
    setError(null);
    fileInput.clearInput();
  };

  const flight = useExportSingleFlight();

  const handleExport = async (format: ImageFormat): Promise<void> => {
    const exportCanvas = exportCanvasRef.current;
    if (!imageSrc || exportingFormats[format] || !exportCanvas) return;
    // The per-format state flag only commits after this handler returns, so a
    // same-task second click still reads `undefined` (B13).
    if (!flight.tryBegin(format)) return;
    beginExport(format);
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
      flight.end(format);
      endExport(format);
    }
  };

  return {
    exportCanvasRef,
    exportCard: {
      disabled: !imageSrc || isRendering,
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
      storageWarning,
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
      onImageInputChange: fileInput.onInputChange,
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
      onOpenImagePicker: fileInput.open,
      onRemoveImage: removeImage,
      previewCanvasRef,
    },
  };
}
