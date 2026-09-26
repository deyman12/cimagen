import { useCallback, useEffect, useRef, useState } from "react";
import { useEditHistory } from "../../../shared/hooks/useEditHistory.js";
import { useBeforeUnload } from "../../../shared/hooks/useBeforeUnload.js";
import type {
  EditHistory,
  HistoryEntry,
} from "../../../shared/hooks/historyTypes.js";
import { downloadCanvas } from "../../../shared/lib/exportImage.js";
import type { ImageFormat } from "../../../shared/lib/exportTypes.js";
import { renderStatisticFrame } from "../lib/statisticFrameRenderer.js";
import {
  getImageAcceptAttribute,
  isValidImage,
  isValidSize,
} from "../../../shared/lib/fileValidation.js";

/** Feature-owned payload persisted by useEditHistory (opaque to the hook). */
export type StatisticFrameHistoryState = {
  topText: string;
  bottomText: string;
  imageFilename: string;
};

type PreviewSize = { width: number; height: number };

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

function buildExportName(imageFilename: string): string {
  const base = imageFilename
    ? imageFilename.replace(/\.[^.]+$/, "")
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
  const [exportingFormats, setExportingFormats] = useState<
    Partial<Record<ImageFormat, boolean>>
  >({});
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const exportCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // NOTE: useEditHistory.js is still plain JS (inferred `any` return); the cast
  // binds it to the documented shared contract without changing runtime.
  const { history, saveEntry, deleteEntry, clearHistory } = useEditHistory(
    "statistic-frame",
  ) as EditHistory<StatisticFrameHistoryState>;
  useBeforeUnload(isDirty);

  const renderCanvases = useCallback(async () => {
    const previewCanvas = previewCanvasRef.current;
    const exportCanvas = exportCanvasRef.current;
    if (!imageSrc || !previewCanvas || !exportCanvas) {
      return;
    }

    setIsRendering(true);
    setError(null);

    try {
      await Promise.all([
        renderStatisticFrame(previewCanvas, imageSrc, topText, bottomText),
        renderStatisticFrame(exportCanvas, imageSrc, topText, bottomText),
      ]);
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
      setIsRendering(false);
    }
  }, [bottomText, imageSrc, topText]);

  useEffect(() => {
    if (debounceRef.current) {
      clearTimeout(debounceRef.current);
    }

    if (!imageSrc) {
      setPreviewSize(null);
      return undefined;
    }

    debounceRef.current = setTimeout(() => {
      renderCanvases();
    }, 180);

    return () => {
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
      // NOTE: readAsDataURL yields a string result; cast preserves the original
      // `result || null` semantics (empty string also becomes null).
      setImageSrc((event.target?.result as string | null) || null);
    };
    reader.onerror = () => {
      setError("Failed to read the file. Please try again.");
    };
    reader.readAsDataURL(file);
  };

  const removeImage = (): void => {
    setImageSrc(null);
    setImageFilename("");
    setPreviewSize(null);
    setError(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const handleExport = async (format: ImageFormat): Promise<void> => {
    const exportCanvas = exportCanvasRef.current;
    if (!imageSrc || exportingFormats[format] || !exportCanvas) {
      return;
    }

    setExportingFormats((current) => ({ ...current, [format]: true }));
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
      setExportingFormats((current) => ({ ...current, [format]: false }));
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
      disabled: !imageSrc,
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
      onImageInputChange: (event: React.ChangeEvent<HTMLInputElement>) => {
        handleFileSelect(event.target.files?.[0] || null);
        event.target.value = "";
      },
      onDragLeave: () => setIsDragging(false),
      onDragOver: (event: React.DragEvent) => {
        event.preventDefault();
        setIsDragging(true);
      },
      onDrop: (event: React.DragEvent) => {
        event.preventDefault();
        setIsDragging(false);
        handleFileSelect(event.dataTransfer.files?.[0] || null);
      },
      onFileSelect: handleFileSelect,
      onOpenImagePicker: () => openFilePicker(fileInputRef.current),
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
