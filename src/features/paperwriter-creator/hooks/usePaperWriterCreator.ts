import { useEffect, useRef, useState } from "react";
import { useEditHistory } from "../../../shared/hooks/useEditHistory.js";
import { useBeforeUnload } from "../../../shared/hooks/useBeforeUnload.js";
import { downloadCanvas } from "../../../shared/lib/exportImage.js";
import type { RenderTicket } from "../../../shared/lib/canvasUtils.js";
import useExportSingleFlight from "../../../shared/hooks/useExportSingleFlight.js";
import { renderPaperWriter } from "../lib/paperWriterRenderer.js";

export type PaperWriterCreatorViewModel = ReturnType<typeof usePaperWriterCreator>;
export type PaperWriterExportCardProps = PaperWriterCreatorViewModel["exportCard"];
export type PaperWriterHistoryPanelProps =
  PaperWriterCreatorViewModel["historyPanel"];
export type PaperWriterPreviewCardProps =
  PaperWriterCreatorViewModel["previewCard"];
export type PaperWriterSettingsCardProps =
  PaperWriterCreatorViewModel["settingsCard"];

// History entries always carry a `state` object (useEditHistory.saveEntry stores it);
// only `text` is relevant to this tool.
type PaperWriterHistoryEntry = { state: { text?: string } };

export default function usePaperWriterCreator() {
  const [text, setText] = useState("");
  const [pages, setPages] = useState<HTMLCanvasElement[]>([]);
  const [currentPage, setCurrentPage] = useState(0);
  const [isRendering, setIsRendering] = useState(false);
  const [isDirty, setIsDirty] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [exportingState, setExportingState] = useState({
    current: false,
    all: false,
  });
  // Two independent keys: paperwriter's existing behaviour lets "current" and
  // "all" run concurrently, and collapsing that is B12's design question.
  const flight = useExportSingleFlight();
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const { history, saveEntry, deleteEntry, clearHistory, storageWarning } =
    useEditHistory("paperwriter");
  useBeforeUnload(isDirty);

  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    if (!text.trim()) {
      setPages([]);
      setCurrentPage(0);
      setIsRendering(false);
      return undefined;
    }

    // The pages array *is* the artifact, so it has to be marked busy while the
    // note is still being paginated: the first export of a re-typed note otherwise
    // downloaded the previous note's page 1 under the new name (PG-35).
    setIsRendering(true);
    const ticket: RenderTicket = { active: true };
    debounceRef.current = setTimeout(async () => {
      setError(null);
      try {
        const fontPath = `${import.meta.env.BASE_URL}fonts/IndieFlower.ttf`;
        const templatePath = `${import.meta.env.BASE_URL}images/before.jpg`;
        const canvases = await renderPaperWriter(text, fontPath, templatePath);
        if (!ticket.active) return;
        setPages(canvases);
        setCurrentPage(0);
      } catch (renderError) {
        // A superseded failure still holds the artifact in its hands: without this,
        // its `setPages([])` could land after the newer note succeeded and leave the
        // export disabled with nothing wrong on the page.
        if (!ticket.active) return;
        console.error(renderError);
        setError("Failed to generate pages. Please try again.");
        setPages([]);
      } finally {
        if (ticket.active) setIsRendering(false);
      }
    }, 220);

    return () => {
      ticket.active = false;
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [text]);

  useEffect(() => {
    if (text) setIsDirty(true);
  }, [text]);

  const downloadCurrent = async () => {
    const canvas = pages[currentPage];
    if (!canvas || exportingState.current) return;
    // `await` means a same-task second click still reads `false` here (B13).
    if (!flight.tryBegin("current")) return;
    setExportingState((current) => ({ ...current, current: true }));
    try {
      await downloadCanvas(
        canvas,
        `handwritten_page_${currentPage + 1}`,
        "png",
        0.92,
      );
      saveEntry(
        {
          text: text.slice(0, 100) + (text.length > 100 ? "..." : ""),
          pageCount: pages.length,
          timestamp: Date.now(),
        },
        canvas.toDataURL("image/webp", 0.2),
      );
      setIsDirty(false);
    } catch (exportError) {
      console.error(exportError);
      setError("Failed to export current page.");
    } finally {
      flight.end("current");
      setExportingState((current) => ({ ...current, current: false }));
    }
  };

  const downloadAll = async () => {
    if (!pages.length || exportingState.all) return;
    if (!flight.tryBegin("all")) return;
    setExportingState((current) => ({ ...current, all: true }));
    try {
      for (let index = 0; index < pages.length; index += 1) {
        // NOTE: index is bounded by pages.length so canvas is always defined;
        // guard added only for noUncheckedIndexedAccess (behavior unchanged).
        const canvas = pages[index];
        if (!canvas) continue;
        await downloadCanvas(
          canvas,
          `handwritten_page_${index + 1}`,
          "png",
          0.92,
        );
        await new Promise((resolve) => setTimeout(resolve, 80));
      }
      setIsDirty(false);
    } catch (exportError) {
      console.error(exportError);
      setError("Failed to export all pages.");
    } finally {
      flight.end("all");
      setExportingState((current) => ({ ...current, all: false }));
    }
  };

  const handleRestore = (entry: PaperWriterHistoryEntry): void => {
    setText(entry.state.text || "");
  };

  return {
    exportCard: {
      disabled: !pages.length || isRendering,
      exportMetadata: [
        ["Pages", pages.length || "-"],
        ["Current", pages.length ? `${currentPage + 1}` : "-"],
        ["Characters", text.length],
        ["Ready", pages.length ? "Yes" : "Enter text"],
      ] as Array<[string, string | number]>,
      exportingState,
      onDownloadAll: downloadAll,
      onDownloadCurrent: downloadCurrent,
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
      currentPage,
      hasPages: pages.length > 0,
      isRendering,
      onNextPage: () =>
        setCurrentPage((current) => Math.min(pages.length - 1, current + 1)),
      onPreviousPage: () =>
        setCurrentPage((current) => Math.max(0, current - 1)),
      pageCount: pages.length,
      pages,
    },
    settingsCard: {
      onTextChange: setText,
      text,
    },
  };
}
