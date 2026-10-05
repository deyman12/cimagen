import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useEditHistory } from "../../../shared/hooks/useEditHistory.js";
import { useBeforeUnload } from "../../../shared/hooks/useBeforeUnload.js";
import useImageFileInput from "../../../shared/hooks/useImageFileInput.js";
import { downloadCanvas } from "../../../shared/lib/exportImage.js";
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

  const renderCanvases = useCallback(async () => {
    if (!previewCanvasRef.current || !exportCanvasRef.current || !imageSrc) {
      return;
    }

    setIsRendering(true);
    setError(null);

    try {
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
      setIsRendering(false);
    }
  }, [currentFilter, imageSrc]);

  useEffect(() => {
    if (debounceRef.current) {
      clearTimeout(debounceRef.current);
    }

    if (!imageSrc) {
      return undefined;
    }

    debounceRef.current = setTimeout(() => {
      renderCanvases();
    }, 150);

    return () => {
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
      disabled: !imageSrc,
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
