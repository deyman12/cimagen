import { useEffect, useState } from "react";
import {
  downloadAnsiPreviewImage,
  downloadAnsiText,
  getAnsiClipboardText,
  type AnsiArtResult,
  type AnsiClipboardMode,
} from "../lib/index.js";
import type { AnsiTerminalTheme } from "../lib/ansiConstants.js";

export default function useAnsiExport({
  ansiResult,
  fontSize,
  lineHeight,
  terminalTheme,
}: {
  ansiResult: AnsiArtResult | null;
  fontSize: number;
  lineHeight: number;
  terminalTheme: AnsiTerminalTheme;
}) {
  const [copyState, setCopyState] = useState<AnsiClipboardMode | null>(null);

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

    await downloadAnsiPreviewImage(ansiResult, {
      fontSize,
      lineHeight,
      themeBackground: terminalTheme.background,
      themeText: terminalTheme.text,
    });
  };

  return {
    copyState,
    copyText,
    downloadPreviewImage,
    downloadText,
  };
}
