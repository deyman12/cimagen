import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useEditHistory } from "../../../shared/hooks/useEditHistory.js";
import { useBeforeUnload } from "../../../shared/hooks/useBeforeUnload.js";
import { downloadCanvas } from "../../../shared/lib/exportImage.js";
import type { RenderTicket } from "../../../shared/lib/canvasUtils.js";
import useExportSingleFlight from "../../../shared/hooks/useExportSingleFlight.js";
import usePerFormatExportFlag from "../../../shared/hooks/usePerFormatExportFlag.js";
import type { ImageFormat } from "../../../shared/lib/exportTypes.js";
import {
  HEIGHT,
  WIDTH,
  renderThumbnail,
} from "../lib/thumbnailRenderer.js";

const PRESET_COLORS = [
  { color: "#020617", label: "Slate 950" },
  { color: "#0f172a", label: "Slate 900" },
  { color: "#111827", label: "Gray 900" },
  { color: "#1e1b4b", label: "Indigo 950" },
  { color: "#1a1a2e", label: "Navy" },
  { color: "#18181b", label: "Zinc 900" },
  { color: "#0b132b", label: "Oxford" },
] as const;

/** One swatch in the fixed background-color palette (public shape for cards). */
export type PresetColor = { readonly color: string; readonly label: string };

/** Persisted per-entry edit state saved into the shared edit history. */
export type ThumbnailHistoryState = { text: string; bgColor: string };

type ThumbnailHistoryEntry = { state?: ThumbnailHistoryState | null };

export type ThumbnailCreatorViewModel = ReturnType<typeof useThumbnailCreator>;
export type ThumbnailPreviewCardProps =
  ThumbnailCreatorViewModel["previewCard"];
export type ThumbnailSettingsCardProps =
  ThumbnailCreatorViewModel["settingsCard"];
export type ThumbnailExportCardProps = ThumbnailCreatorViewModel["exportCard"];
export type ThumbnailHistoryPanelProps =
  ThumbnailCreatorViewModel["historyPanel"];

function slugify(value: string): string {
  return (
    value
      .toLowerCase()
      .replace(/[^\w\s-]/g, "")
      .replace(/\s+/g, "-")
      .replace(/-+/g, "-")
      .replace(/^-|-$/g, "") || "thumbnail"
  );
}

export default function useThumbnailCreator() {
  const [text, setText] = useState("");
  const [bgColor, setBgColor] = useState<string>(PRESET_COLORS[0].color);
  const [error, setError] = useState<string | null>(null);
  const [isRendering, setIsRendering] = useState(false);
  const [isDirty, setIsDirty] = useState(false);
  const {
    exportingFormats,
    beginExport,
    endExport,
  } = usePerFormatExportFlag<ImageFormat>();
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const exportCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const { history, saveEntry, deleteEntry, clearHistory, storageWarning } =
    useEditHistory("thumbnail");
  useBeforeUnload(isDirty);

  const renderCanvases = useCallback(async (ticket: RenderTicket) => {
    // Capture refs once so the null-check narrowing survives the later
    // setState/await calls (same control flow as the original guard).
    const previewCanvas = previewCanvasRef.current;
    const exportCanvas = exportCanvasRef.current;
    if (!previewCanvas || !exportCanvas) {
      if (ticket.active) setIsRendering(false);
      return;
    }

    setError(null);

    try {
      if (!ticket.active) return;
      // The preview is CSS-stretched to the card width, so it is rendered at
      // device pixel ratio; the export canvas stays at the advertised 800x400
      // because downloadCanvas and the history preview read its bitmap.
      const previewScale = Math.min(window.devicePixelRatio || 1, 2);
      await Promise.all([
        renderThumbnail(previewCanvas, text, bgColor, previewScale),
        renderThumbnail(exportCanvas, text, bgColor),
      ]);
    } catch (renderError) {
      console.error(renderError);
      setError(
        renderError instanceof Error && renderError.message
          ? renderError.message
          : "Failed to render thumbnail preview.",
      );
    } finally {
      if (ticket.active) setIsRendering(false);
    }
  }, [bgColor, text]);

  useEffect(() => {
    if (debounceRef.current) {
      clearTimeout(debounceRef.current);
    }

    // The title is the filename, so this is the route where an early click does
    // the most damage: the artifact arrives named for the new title carrying the
    // old one's pixels (PG-35).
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
  }, [renderCanvases]);

  useEffect(() => {
    if (text.trim().length > 0 || bgColor !== PRESET_COLORS[0].color) {
      setIsDirty(true);
    }
  }, [bgColor, text]);

  const flight = useExportSingleFlight();

  const handleExport = async (format: ImageFormat): Promise<void> => {
    const exportCanvas = exportCanvasRef.current;
    if (!text.trim() || exportingFormats[format] || !exportCanvas) {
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
        slugify(text),
        format,
        format === "webp" ? 0.9 : 0.92,
      );
      const previewDataUrl = exportCanvas.toDataURL("image/webp", 0.3);
      saveEntry({ text, bgColor }, previewDataUrl);
      setIsDirty(false);
    } catch (exportError) {
      console.error(exportError);
      setError(
        exportError instanceof Error && exportError.message
          ? exportError.message
          : `Failed to export ${format.toUpperCase()} thumbnail.`,
      );
    } finally {
      flight.end(format);
      endExport(format);
    }
  };

  const handleRestore = (entry: ThumbnailHistoryEntry): void => {
    if (!entry.state) {
      return;
    }

    setText(entry.state.text || "");
    setBgColor(entry.state.bgColor || PRESET_COLORS[0].color);
    setError(null);
  };

  const exportMetadata = useMemo<Array<[string, string]>>(
    () => [
      ["Size", `${WIDTH} x ${HEIGHT}`],
      ["Text", text.trim() ? `${text.trim().length} chars` : "-"],
      ["Background", bgColor],
      ["Ready", text.trim() ? "Yes" : "Enter text"],
    ],
    [bgColor, text],
  );

  return {
    error,
    exportCard: {
      disabled: !text.trim() || isRendering,
      exportMetadata,
      exportingFormats,
      onExport: handleExport,
    },
    historyPanel: {
      history,
      storageWarning,
      onClear: clearHistory,
      onDelete: deleteEntry,
      onRestore: handleRestore,
    },
    previewCard: {
      isRendering,
      previewCanvasRef,
    },
    settingsCard: {
      bgColor,
      onBackgroundChange: setBgColor,
      onTextChange: setText,
      presetColors: PRESET_COLORS,
      text,
    },
    hiddenExportCanvasRef: exportCanvasRef,
  };
}
