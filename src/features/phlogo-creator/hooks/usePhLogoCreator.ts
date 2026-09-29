import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { useEditHistory } from "../../../shared/hooks/useEditHistory.js";
import { useBeforeUnload } from "../../../shared/hooks/useBeforeUnload.js";
import { downloadCanvas } from "../../../shared/lib/exportImage.js";
import useExportSingleFlight from "../../../shared/hooks/useExportSingleFlight.js";
import type { ImageFormat } from "../../../shared/lib/exportTypes.js";
import type { HistoryEntry } from "../../../shared/hooks/historyTypes.js";
import { renderPhLogo } from "../lib/phLogoRenderer.js";

/** Opaque-to-useEditHistory payload persisted per entry (JSON round-trip). */
type PhLogoHistoryState = { text1?: string; text2?: string };

function buildFilename(text1: string, text2: string): string {
  return `phlogo_${(text1 || "left").replace(/\s+/g, "_")}_${(text2 || "right").replace(/\s+/g, "_")}`;
}

export type PhLogoCreatorViewModel = ReturnType<typeof usePhLogoCreator>;
export type PhLogoExportCardProps = PhLogoCreatorViewModel["exportCard"];
export type PhLogoHistoryPanelProps = PhLogoCreatorViewModel["historyPanel"];
export type PhLogoPreviewCardProps = PhLogoCreatorViewModel["previewCard"];
export type PhLogoSettingsCardProps = PhLogoCreatorViewModel["settingsCard"];

export default function usePhLogoCreator() {
  const [text1, setText1] = useState("");
  const [text2, setText2] = useState("");
  const [isRendering, setIsRendering] = useState(false);
  const [isDirty, setIsDirty] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [exportingFormats, setExportingFormats] = useState<
    Record<string, boolean>
  >({});
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const exportCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const { history, saveEntry, deleteEntry, clearHistory, storageWarning } =
    useEditHistory("phlogo");
  useBeforeUnload(isDirty);

  const renderCanvases = useCallback(async (): Promise<void> => {
    if (
      !text1.trim() ||
      !text2.trim() ||
      !previewCanvasRef.current ||
      !exportCanvasRef.current
    )
      return;

    setIsRendering(true);
    setError(null);

    try {
      const fontPath = `${import.meta.env.BASE_URL}fonts/expressway-rg.ttf`;
      const canvas = await renderPhLogo(text1, text2, fontPath);
      [previewCanvasRef.current, exportCanvasRef.current].forEach((target) => {
        // NOTE (behavior freeze): JS never checked the 2d context for null;
        // `!` preserves the same TypeError-on-null runtime behavior.
        const ctx = target.getContext("2d")!;
        target.width = canvas.width;
        target.height = canvas.height;
        ctx.clearRect(0, 0, target.width, target.height);
        ctx.drawImage(canvas, 0, 0);
      });
    } catch (renderError) {
      console.error(renderError);
      // NOTE (behavior freeze): original read `.message` off any throwable
      // (and crashed on null); the cast keeps that exact behavior.
      const message = (renderError as { message?: string }).message;
      setError(message || "Failed to generate image. Please try again.");
    } finally {
      setIsRendering(false);
    }
  }, [text1, text2]);

  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    if (!text1.trim() || !text2.trim()) return undefined;
    debounceRef.current = setTimeout(renderCanvases, 180);
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [renderCanvases, text1, text2]);

  useEffect(() => {
    if (text1 || text2) setIsDirty(true);
  }, [text1, text2]);

  const flight = useExportSingleFlight();

  const handleExport = async (format: ImageFormat): Promise<void> => {
    if (
      !text1.trim() ||
      !text2.trim() ||
      exportingFormats[format] ||
      !exportCanvasRef.current
    )
      return;
    // The per-format state flag only commits after this handler returns, so a
    // same-task second click still reads `undefined` (B13).
    if (!flight.tryBegin(format)) return;
    setExportingFormats((current) => ({ ...current, [format]: true }));
    setError(null);

    try {
      await downloadCanvas(
        exportCanvasRef.current,
        buildFilename(text1, text2),
        format,
        format === "webp" ? 0.9 : 0.92,
      );
      saveEntry(
        { text1, text2 },
        exportCanvasRef.current.toDataURL("image/webp", 0.2),
      );
      setIsDirty(false);
    } catch (exportError) {
      console.error(exportError);
      // NOTE (behavior freeze): same `.message`-on-any-throwable cast as above.
      const message = (exportError as { message?: string }).message;
      setError(message || `Failed to export ${format.toUpperCase()} image.`);
    } finally {
      flight.end(format);
      setExportingFormats((current) => ({ ...current, [format]: false }));
    }
  };

  const handleRestore = (entry: HistoryEntry<PhLogoHistoryState>): void => {
    setText1(entry.state.text1 || "");
    setText2(entry.state.text2 || "");
  };

  const exportMetadata = useMemo<Array<[string, ReactNode]>>(
    () => [
      ["Left", text1 || "-"],
      ["Right", text2 || "-"],
      ["Ready", text1.trim() && text2.trim() ? "Yes" : "Enter both texts"],
      ["Style", "PH Logo"],
    ],
    [text1, text2],
  );

  return {
    exportCanvasRef,
    exportCard: {
      disabled: !text1.trim() || !text2.trim(),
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
      hasContent: Boolean(text1.trim() && text2.trim()),
      isRendering,
      previewCanvasRef,
    },
    settingsCard: {
      onText1Change: setText1,
      onText2Change: setText2,
      text1,
      text2,
    },
  };
}
