import useClipboardCopy from "../../../shared/hooks/useClipboardCopy.js";
import { downloadPaletteText } from "../lib/index.js";

export type UsePaletteExportArgs = {
  onError: (message: string) => void;
};

export type UsePaletteExportResult = {
  copyState: string | null;
  copyText: (value: string, label: string) => Promise<void>;
  downloadText: (value: string, extension: string) => void;
};

export default function usePaletteExport({
  onError,
}: UsePaletteExportArgs): UsePaletteExportResult {
  const { copiedKey, copyText: copy } = useClipboardCopy({ onError });

  const copyText = async (value: string, label: string): Promise<void> => {
    await copy(label, value);
  };

  const downloadText = (value: string, extension: string): void => {
    if (!value) {
      return;
    }

    downloadPaletteText(value, extension);
  };

  return {
    copyState: copiedKey,
    copyText,
    downloadText,
  };
}
