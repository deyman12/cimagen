import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useEditHistory } from "../../../shared/hooks/useEditHistory.js";
import { useBeforeUnload } from "../../../shared/hooks/useBeforeUnload.js";
import { downloadCanvas } from "../../../shared/lib/exportImage.js";
import type { RenderTicket } from "../../../shared/lib/canvasUtils.js";
import useExportSingleFlight from "../../../shared/hooks/useExportSingleFlight.js";
import usePerFormatExportFlag from "../../../shared/hooks/usePerFormatExportFlag.js";
import type { ImageFormat } from "../../../shared/lib/exportTypes.js";
import type { EditHistory, HistoryEntry } from "../../../shared/hooks/historyTypes.js";
import { renderBlackpink } from "../lib/blackpinkRenderer.js";

/** Feature-owned history payload (restored via `entry.state.text || ""`). */
type BlackpinkHistoryState = { text?: string };

function buildFilename(text: string): string {
  return `blackpink_${(text || "logo").slice(0, 20).replace(/\s+/g, "_")}`;
}

export type BlackpinkCreatorViewModel = ReturnType<typeof useBlackpinkCreator>;
export type BlackpinkPreviewCardProps = BlackpinkCreatorViewModel["previewCard"];
export type BlackpinkSettingsCardProps = BlackpinkCreatorViewModel["settingsCard"];
export type BlackpinkExportCardProps = BlackpinkCreatorViewModel["exportCard"];
export type BlackpinkHistoryPanelProps = BlackpinkCreatorViewModel["historyPanel"];

export default function useBlackpinkCreator() {
  const [text, setText] = useState("");
  const [isRendering, setIsRendering] = useState(false);
  const [isDirty, setIsDirty] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const {
    exportingFormats,
    beginExport,
    endExport,
  } = usePerFormatExportFlag<ImageFormat>();
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const exportCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // NOTE: useEditHistory is still untyped legacy JS; this assertion only names
  // its documented shape (shared/hooks/historyTypes.ts) — runtime unchanged.
  const { history, saveEntry, deleteEntry, clearHistory, storageWarning } = useEditHistory(
    "blackpink",
  ) as EditHistory<BlackpinkHistoryState>;
  useBeforeUnload(isDirty);

  const renderCanvases = useCallback(async (ticket: RenderTicket) => {
    if (!text.trim() || !previewCanvasRef.current || !exportCanvasRef.current) {
      if (ticket.active) setIsRendering(false);
      return;
    }

    setError(null);

    try {
      const fontPath = `${import.meta.env.BASE_URL}fonts/blackpink.otf`;
      const canvas = await renderBlackpink(text, fontPath);
      if (!ticket.active) return;
      [previewCanvasRef.current, exportCanvasRef.current].forEach((target) => {
        // NOTE: `!` preserves the JS behavior where a null 2D context throws a
        // TypeError that the surrounding try/catch turns into the error banner.
        const ctx = target.getContext("2d")!;
        target.width = canvas.width;
        target.height = canvas.height;
        ctx.clearRect(0, 0, target.width, target.height);
        ctx.drawImage(canvas, 0, 0);
      });
    } catch (renderError) {
      console.error(renderError);
      setError(
        (renderError as { message?: string }).message ||
          "Failed to generate image. Please try again.",
      );
    } finally {
      if (ticket.active) setIsRendering(false);
    }
  }, [text]);

  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    if (!text.trim()) {
      setIsRendering(false);
      return undefined;
    }
    // Busy from the moment the text changes, not from when the timer fires: the
    // wordmark's width is the text's width, so an early click returned 2500 px of
    // HELLO WORLD when asked for 3271 px of TOTALLY DIFFERENT (PG-35).
    setIsRendering(true);
    const ticket: RenderTicket = { active: true };
    debounceRef.current = setTimeout(() => {
      void renderCanvases(ticket);
    }, 180);
    return () => {
      ticket.active = false;
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [renderCanvases, text]);

  useEffect(() => {
    if (text) {
      setIsDirty(true);
    }
  }, [text]);

  const flight = useExportSingleFlight();

  const handleExport = async (format: ImageFormat): Promise<void> => {
    if (!text.trim() || exportingFormats[format] || !exportCanvasRef.current)
      return;

    // The per-format state flag only commits after this handler returns, so a
    // same-task second click still reads `undefined` (B13).
    if (!flight.tryBegin(format)) return;
    beginExport(format);
    setError(null);

    try {
      await downloadCanvas(
        exportCanvasRef.current,
        buildFilename(text),
        format,
        format === "webp" ? 0.9 : 0.92,
      );
      saveEntry({ text }, exportCanvasRef.current.toDataURL("image/webp", 0.2));
      setIsDirty(false);
    } catch (exportError) {
      console.error(exportError);
      setError(
        (exportError as { message?: string }).message ||
          `Failed to export ${format.toUpperCase()} image.`,
      );
    } finally {
      flight.end(format);
      endExport(format);
    }
  };

  const handleRestore = (entry: HistoryEntry<BlackpinkHistoryState>): void => {
    setText(entry.state.text || "");
    setError(null);
  };

  const exportMetadata = useMemo<Array<[string, string]>>(
    () => [
      ["Text", text.trim() ? `${text.trim().length} chars` : "-"],
      [
        "Canvas",
        previewCanvasRef.current
          ? `${previewCanvasRef.current.width} x ${previewCanvasRef.current.height}`
          : "-",
      ],
      ["Ready", text.trim() ? "Yes" : "Enter text"],
      ["Style", "Blackpink"],
    ],
    // NOTE (latent, preserved): previewCanvasRef size is read here but refs do
    // not re-run the memo; stale until `text` changes. Behavior frozen.
    [text],
  );

  return {
    exportCanvasRef,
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
    pageState: { error },
    previewCard: {
      hasContent: Boolean(text.trim()),
      isRendering,
      previewCanvasRef,
    },
    settingsCard: {
      onTextChange: setText,
      text,
    },
  };
}
