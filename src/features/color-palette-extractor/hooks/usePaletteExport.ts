import { useState } from "react";
import { downloadPaletteText } from "../lib/index.js";

export type UsePaletteExportArgs = {
  onError?: (message: string) => void;
};

export type UsePaletteExportResult = {
  copyState: string | null;
  copyText: (value: string, label: string) => Promise<void>;
  downloadText: (value: string, extension: string) => void;
};

export default function usePaletteExport({
  onError,
}: UsePaletteExportArgs): UsePaletteExportResult {
  const [copyState, setCopyState] = useState<string | null>(null);

  const copyText = async (value: string, label: string): Promise<void> => {
    if (!value) {
      return;
    }

    try {
      await navigator.clipboard.writeText(value);
      setCopyState(label);
      setTimeout(() => setCopyState(null), 1500);
    } catch (copyError) {
      console.error(copyError);
      onError?.("Clipboard access failed. You can still download the export.");
    }
  };

  const downloadText = (value: string, extension: string): void => {
    if (!value) {
      return;
    }

    downloadPaletteText(value, extension);
  };

  return {
    copyState,
    copyText,
    downloadText,
  };
}
