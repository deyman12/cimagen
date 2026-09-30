import { useEffect, useState } from "react";
import {
  downloadAnsiPreviewImage,
  downloadAnsiText,
  getAnsiClipboardText,
  type AnsiArtResult,
  type AnsiClipboardMode,
} from "../lib/index.js";
import type { AnsiTerminalTheme } from "../lib/ansiConstants.js";
import useExportSingleFlight from "../../../shared/hooks/useExportSingleFlight.js";

export default function useAnsiExport({
  ansiResult,
  fontSize,
  lineHeight,
  onError,
  terminalTheme,
}: {
  ansiResult: AnsiArtResult | null;
  fontSize: number;
  lineHeight: number;
  onError: (message: string | null) => void;
  terminalTheme: AnsiTerminalTheme;
}) {
  const [copyState, setCopyState] = useState<AnsiClipboardMode | null>(null);
  const flight = useExportSingleFlight();

  useEffect(() => {
    if (!copyState) {
      return undefined;
    }

    const timeout = setTimeout(() => setCopyState(null), 1500);
    return () => clearTimeout(timeout);
  }, [copyState]);

  const copyText = async (mode: AnsiClipboardMode): Promise<void> => {
    if (!ansiResult) {
      return;
    }

    const value = getAnsiClipboardText(ansiResult, mode);
    await navigator.clipboard.writeText(value);
    setCopyState(mode);
  };

  const downloadText = (extension: string): void => {
    if (!ansiResult) {
      return;
    }

    downloadAnsiText(ansiResult, extension);
  };

  const downloadPreviewImage = async (): Promise<void> => {
    if (!ansiResult) {
      return;
    }

    // This path had no re-entry check at all: every click re-ran the terminal
    // raster build and emitted its own PNG (B13).
    if (!flight.tryBegin()) return;

    onError(null);

    try {
      await downloadAnsiPreviewImage(ansiResult, {
        fontSize,
        lineHeight,
        themeBackground: terminalTheme.background,
        themeText: terminalTheme.text,
      });
    } catch (exportError) {
      // Until C3 this rejected into the click handler with no catch: the encode
      // failure was an unhandled rejection and the page said nothing.
      console.error(exportError);
      onError(
        (exportError instanceof Error
          ? exportError.message
          : undefined) || "Failed to export ANSI art.",
      );
    } finally {
      flight.end();
    }
  };

  return {
    copyState,
    copyText,
    downloadPreviewImage,
    downloadText,
  };
}
