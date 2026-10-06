import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useEditHistory } from "../../../shared/hooks/useEditHistory.js";
import { useBeforeUnload } from "../../../shared/hooks/useBeforeUnload.js";
import useImageFileInput from "../../../shared/hooks/useImageFileInput.js";
import { downloadCanvas } from "../../../shared/lib/exportImage.js";
import type { RenderTicket } from "../../../shared/lib/canvasUtils.js";
import useExportSingleFlight from "../../../shared/hooks/useExportSingleFlight.js";
import usePerFormatExportFlag from "../../../shared/hooks/usePerFormatExportFlag.js";
import type { ImageFormat } from "../../../shared/lib/exportTypes.js";
import {
  DUOTONE_FILTERS,
  renderDuotone,
  type DuotoneFilter,
} from "../lib/duotoneRenderer.js";
import { getImageAcceptAttribute } from "../../../shared/lib/fileValidation.js";

function getExportFilename(
  imageFilename: string,
  activeFilter: string,
): string {
  const base = imageFilename
    ? imageFilename.replace(/\.[^.]+$/, "")
    : "duotone";
  return `duotone_${activeFilter}_${base}`;
}

export type DuotoneCreatorViewModel = ReturnType<typeof useDuotoneCreator>;
export type DuotonePreviewCardProps = DuotoneCreatorViewModel["previewCard"];
export type DuotoneSettingsCardProps =
  DuotoneCreatorViewModel["settingsCard"];
export type DuotoneExportCardProps = DuotoneCreatorViewModel["exportCard"];
export type DuotoneHistoryPanelProps = DuotoneCreatorViewModel["historyPanel"];

export default function useDuotoneCreator() {
  const [imageSrc, setImageSrc] = useState<string | null>(null);
  const [imageFilename, setImageFilename] = useState("");
  const [activeFilter, setActiveFilter] = useState("original");
  const [isRendering, setIsRendering] = useState(false);
  const [isDirty, setIsDirty] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const {
    exportingFormats,
    beginExport,
    endExport,
  } = usePerFormatExportFlag();

  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const exportCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const { history, saveEntry, deleteEntry, clearHistory, storageWarning } =
    useEditHistory("duotone");
  useBeforeUnload(isDirty);

  const currentFilter = useMemo<DuotoneFilter>(
    () =>
      DUOTONE_FILTERS.find((entry) => entry.id === activeFilter) ||
      // DUOTONE_FILTERS is a non-empty constant array, so [0] always exists.
      DUOTONE_FILTERS[0]!,
    [activeFilter],
  );

  const renderCanvases = useCallback(
    async (ticket: RenderTicket) => {
      if (!previewCanvasRef.current || !exportCanvasRef.current || !imageSrc) {
        // The caller marked this render busy before scheduling it, so every exit
        // has to unmark it: a bail-out that leaves the flag set keeps the export
        // button disabled forever, which is worse than the stale frame it prevents.
        if (ticket.active) setIsRendering(false);
        return;
      }

      setError(null);

      try {
        // A render the user superseded before it started painting is dropped here.
        // One already inside `renderDuotone` cannot be cancelled from this side — the
        // decode and the draw are one call — which is why the flag below is cleared
        // only by the newest ticket, never by a stale one.
        if (!ticket.active) return;
        await Promise.all([
          renderDuotone(previewCanvasRef.current, imageSrc, {
            classic: currentFilter.classic,
            reverse: currentFilter.reverse,
          }),
          renderDuotone(exportCanvasRef.current, imageSrc, {
            classic: currentFilter.classic,
            reverse: currentFilter.reverse,
          }),
        ]);
      } catch (renderError) {
        console.error(renderError);
        setError(
          (renderError instanceof Error
            ? renderError.message
            : undefined) ||
            "Failed to render duotone preview.",
        );
      } finally {
        if (ticket.active) setIsRendering(false);
      }
    },
    [currentFilter, imageSrc],
  );

  useEffect(() => {
    if (debounceRef.current) {
      clearTimeout(debounceRef.current);
    }

    if (!imageSrc) {
      setIsRendering(false);
      return undefined;
    }

    // The export card waits on this flag, so it has to cover the debounce window
    // as well as the paint: the button must not enable on a canvas that still
    // holds the previous picture (PG-35).
    setIsRendering(true);
    const ticket: RenderTicket = { active: true };
    debounceRef.current = setTimeout(() => {
      void renderCanvases(ticket);
    }, 150);

    return () => {
      ticket.active = false;
      if (debounceRef.current) {
        clearTimeout(debounceRef.current);
      }
    };
  }, [imageSrc, renderCanvases]);

  useEffect(() => {
    if (imageSrc) {
      setIsDirty(true);
    }
  }, [imageSrc, activeFilter]);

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
        getExportFilename(imageFilename, activeFilter),
        format,
        format === "webp" ? 0.9 : 0.92,
      );
      const previewDataUrl = exportCanvas.toDataURL("image/webp", 0.2);
      saveEntry({ filter: activeFilter, imageFilename }, previewDataUrl);
      setIsDirty(false);
    } catch (exportError) {
      console.error(exportError);
      setError(
        (exportError instanceof Error
          ? exportError.message
          : undefined) ||
          `Failed to export ${format.toUpperCase()} duotone.`,
      );
    } finally {
      flight.end(format);
      endExport(format);
    }
  };

  const handleRestore = (entry: {
    state?: { filter?: string } | null;
  }): void => {
    if (!entry.state) return;
    setActiveFilter(entry.state.filter || "original");
    setError(null);
  };

  return {
    exportCard: {
      disabled: !imageSrc || isRendering,
      exportMetadata: [
        ["Filter", currentFilter.label],
        ["Image", imageFilename || "-"],
        ["Classic", currentFilter.classic ? "Yes" : "No"],
        ["Reverse", currentFilter.reverse ? "Yes" : "No"],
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
    settingsCard: {
      activeFilter,
      filters: DUOTONE_FILTERS,
      onFilterChange: setActiveFilter,
    },
  };
}
