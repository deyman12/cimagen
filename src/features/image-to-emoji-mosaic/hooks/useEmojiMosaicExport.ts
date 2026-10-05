import {
  downloadEmojiImage,
  downloadEmojiJson,
  downloadEmojiText,
} from "../lib/index.js";
import type { EmojiMosaicResult, EmojiSettings } from "../lib/index.js";
import type { ImageFormat } from "../../../shared/lib/exportTypes.js";
import useClipboardCopy from "../../../shared/hooks/useClipboardCopy.js";
import useExportSingleFlight from "../../../shared/hooks/useExportSingleFlight.js";
import usePerFormatExportFlag from "../../../shared/hooks/usePerFormatExportFlag.js";

export default function useEmojiMosaicExport({
  backgroundValue,
  mosaic,
  onError,
  settings,
}: {
  backgroundValue: string;
  mosaic: EmojiMosaicResult | null;
  onError: (message: string) => void;
  settings: EmojiSettings;
}) {
  const { copiedKey, copyText: copy } = useClipboardCopy({ onError });
  const {
    exportingFormats,
    beginExport,
    endExport,
  } = usePerFormatExportFlag();
  const flight = useExportSingleFlight();

  const copyText = async (): Promise<void> => {
    if (!mosaic?.text) {
      return;
    }

    await copy("emoji-text", mosaic.text);
  };

  const downloadTxt = (): void => {
    if (!mosaic) {
      return;
    }

    downloadEmojiText(mosaic);
  };

  const downloadJson = (): void => {
    if (!mosaic) {
      return;
    }

    downloadEmojiJson(mosaic);
  };

  const downloadImage = async (format: ImageFormat): Promise<void> => {
    if (!mosaic || exportingFormats[format]) {
      return;
    }
    // State-only per-format flag: a same-task second click still sees it unset
    // and re-renders the whole mosaic raster (B13).
    if (!flight.tryBegin(format)) return;

    beginExport(format);
    try {
      await downloadEmojiImage(
        mosaic,
        {
          fontSize: settings.tileSize,
          lineHeight: settings.lineHeight,
          background: backgroundValue,
          padding: 24,
        },
        format,
      );
    } catch (exportError) {
      console.error(exportError);
      onError?.(
        (exportError instanceof Error ? exportError.message : undefined) ||
          `Failed to export ${format.toUpperCase()} mosaic.`,
      );
    } finally {
      flight.end(format);
      endExport(format);
    }
  };

  return {
    copyState: copiedKey !== null,
    copyText,
    downloadImage,
    downloadJson,
    downloadTxt,
    exportingFormats,
  };
}
