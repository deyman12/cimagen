import { useCallback, useEffect, useRef, useState } from "react";
import { useEditHistory } from "../../../shared/hooks/useEditHistory.js";
import type { RenderTicket } from "../../../shared/lib/canvasUtils.js";
import { useBeforeUnload } from "../../../shared/hooks/useBeforeUnload.js";
import useImageFileInput from "../../../shared/hooks/useImageFileInput.js";
import type {
  EditHistory,
  HistoryEntry,
} from "../../../shared/hooks/historyTypes.js";
import { downloadCanvas, stripExtension } from "../../../shared/lib/exportImage.js";
import useExportSingleFlight from "../../../shared/hooks/useExportSingleFlight.js";
import usePerFormatExportFlag from "../../../shared/hooks/usePerFormatExportFlag.js";
import type { ImageFormat } from "../../../shared/lib/exportTypes.js";
import { renderStatisticFrame } from "../lib/statisticFrameRenderer.js";
import { getImageAcceptAttribute } from "../../../shared/lib/fileValidation.js";

/** Feature-owned payload persisted by useEditHistory (opaque to the hook). */
export type StatisticFrameHistoryState = {
  topText: string;
  bottomText: string;
  imageFilename: string;
};

type PreviewSize = { width: number; height: number };

function buildExportName(imageFilename: string): string {
  const base = imageFilename
    ? stripExtension(imageFilename)
    : "statistic-frame";
  return `statistic-frame-${base}`;
}

export type StatisticFrameCreatorViewModel =
  ReturnType<typeof useStatisticFrameCreator>;
export type StatisticFramePreviewCardProps =
  StatisticFrameCreatorViewModel["previewCard"];
export type StatisticFrameSettingsCardProps =
  StatisticFrameCreatorViewModel["settingsCard"];
export type StatisticFrameExportCardProps =
  StatisticFrameCreatorViewModel["exportCard"];
export type StatisticFrameHistoryPanelProps =
  StatisticFrameCreatorViewModel["historyPanel"];

export default function useStatisticFrameCreator() {
  const [topText, setTopText] = useState("287621 FRAMES");
  const [bottomText, setBottomText] = useState("SUCCESSFULLY UPLOADED!");
  const [imageSrc, setImageSrc] = useState<string | null>(null);
  const [imageFilename, setImageFilename] = useState("");
  const [previewSize, setPreviewSize] = useState<PreviewSize | null>(null);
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

  // NOTE: useEditHistory.js is still plain JS (inferred `any` return); the cast
  // binds it to the documented shared contract without changing runtime.
  const { history, saveEntry, deleteEntry, clearHistory, storageWarning } = useEditHistory(
    "statistic-frame",
  ) as EditHistory<StatisticFrameHistoryState>;
  useBeforeUnload(isDirty);

  const renderCanvases = useCallback(
    async (ticket: RenderTicket) => {
      const previewCanvas = previewCanvasRef.current;
      const exportCanvas = exportCanvasRef.current;
      if (!imageSrc || !previewCanvas || !exportCanvas) {
        if (ticket.active) setIsRendering(false);
        return;
      }

      setError(null);

      try {
        if (!ticket.active) return;
        await Promise.all([
          renderStatisticFrame(previewCanvas, imageSrc, topText, bottomText),
          renderStatisticFrame(exportCanvas, imageSrc, topText, bottomText),
        ]);
        if (!ticket.active) return;
        setPreviewSize({ width: previewCanvas.width, height: previewCanvas.height });
      } catch (renderError) {
        console.error(renderError);
        // NOTE: original read `.message` off the caught value untyped; kept the
        // message-or-fallback behavior instead of narrowing to Error only.
        setError(
          (renderError as { message?: string } | null)?.message ||
            "Failed to render statistic frame.",
        );
      } finally {
        if (ticket.active) setIsRendering(false);
      }
    },
    [bottomText, imageSrc, topText],
  );

  useEffect(() => {
    if (debounceRef.current) {
      clearTimeout(debounceRef.current);
    }

    if (!imageSrc) {
      setPreviewSize(null);
      setIsRendering(false);
      return undefined;
    }

    // Set before the timer, not inside it: the export card waits on this flag and
    // the statistic the user typed is not on the canvas until the pass has run
    // (PG-35).
    setIsRendering(true);
    const ticket: RenderTicket = { active: true };
    debounceRef.current = setTimeout(() => {
      void renderCanvases(ticket);
    }, 180);

    return () => {
      ticket.active = false;
      if (debounceRef.current) {
        clearTimeout(debounceRef.current);
      }
    };
  }, [imageSrc, renderCanvases]);

  useEffect(() => {
    if (imageSrc && (topText.trim() || bottomText.trim())) {
      setIsDirty(true);
    }
  }, [bottomText, imageSrc, topText]);

  const fileInput = useImageFileInput({
      acceptPaste: true,
    onError: setError,
    onFileAccepted: (file) => setImageFilename(file.name),
    // NOTE: `src || null` preserves the original `result || null` semantics
    // (an empty result also becomes null).
    onImage: (_file, src) => setImageSrc(src || null),
  });
  const fileInputRef = fileInput.inputRef;

  const removeImage = (): void => {
    setImageSrc(null);
    setImageFilename("");
    setPreviewSize(null);
    setError(null);
    fileInput.clearInput();
  };

  const flight = useExportSingleFlight();

  const handleExport = async (format: ImageFormat): Promise<void> => {
    const exportCanvas = exportCanvasRef.current;
    if (!imageSrc || exportingFormats[format] || !exportCanvas) {
      return;
    }

    // The per-format state flag only commits after this handler returns, so a
    // same-task second click still reads `undefined` (B13).
    if (!flight.tryBegin(format)) return;
    beginExport(format);
    setError(null);

    try {
      await downloadCanvas(
        exportCanvas,
        buildExportName(imageFilename),
        format,
        format === "webp" ? 0.9 : 0.92,
      );
      const previewDataUrl = exportCanvas.toDataURL("image/webp", 0.2);
      saveEntry({ topText, bottomText, imageFilename }, previewDataUrl);
      setIsDirty(false);
    } catch (exportError) {
      console.error(exportError);
      // NOTE: same message-or-fallback contract as the render catch above.
      setError(
        (exportError as { message?: string } | null)?.message ||
          `Failed to export ${format.toUpperCase()} frame.`,
      );
    } finally {
      flight.end(format);
      endExport(format);
    }
  };

  const handleRestore = (
    entry: HistoryEntry<StatisticFrameHistoryState>,
  ): void => {
    if (!entry.state) {
      // NOTE: `state` is typed non-null but localStorage JSON round-trip can
      // omit it; the original falsy guard is preserved.
      return;
    }

    setTopText(entry.state.topText || "");
    setBottomText(entry.state.bottomText || "");
    setError(null);
  };

  return {
    exportCard: {
      disabled: !imageSrc || isRendering,
      exportMetadata: [
        ["Image", imageFilename || "-"],
        [
          "Aspect",
          previewSize ? `${previewSize.width}:${previewSize.height}` : "-",
        ],
        ["Top", topText || "-"],
        ["Bottom", bottomText || "-"],
      ] as Array<[string, string]>,
      exportingFormats,
      onExport: handleExport,
    },
    hiddenExportCanvasRef: exportCanvasRef,
    historyPanel: {
      history,
      storageWarning,
      onClear: clearHistory,
      onDelete: deleteEntry,
      onRestore: handleRestore,
    },
    pageState: {
      error,
    },
    previewCard: {
      hasImage: Boolean(imageSrc),
      imageFilename,
      imageSrc,
      inputAccept: getImageAcceptAttribute(),
      isDragging,
      isRendering,
      onImageInputChange: fileInput.onInputChange,
      onDragLeave: () => setIsDragging(false),
      onDragOver: (event: React.DragEvent) => {
        event.preventDefault();
        setIsDragging(true);
      },
      onDrop: (event: React.DragEvent) => {
        event.preventDefault();
        setIsDragging(false);
        fileInput.selectFile(event.dataTransfer.files?.[0] || null);
      },
      onFileSelect: fileInput.selectFile,
      onOpenImagePicker: fileInput.open,
      onRemoveImage: removeImage,
      previewCanvasRef,
      previewSize,
      fileInputRef,
    },
    settingsCard: {
      bottomText,
      onBottomTextChange: setBottomText,
      onTopTextChange: setTopText,
      topText,
    },
  };
}
