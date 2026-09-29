import { useEffect, useState } from "react";
import {
  downloadEmojiImage,
  downloadEmojiJson,
  downloadEmojiText,
} from "../lib/index.js";
import type { EmojiMosaicResult, EmojiSettings } from "../lib/index.js";
import type { ImageFormat } from "../../../shared/lib/exportTypes.js";
import useExportSingleFlight from "../../../shared/hooks/useExportSingleFlight.js";

export default function useEmojiMosaicExport({
  backgroundValue,
  mosaic,
  onError,
  settings,
}: {
  backgroundValue: string;
  mosaic: EmojiMosaicResult | null;
  onError?: ((message: string) => void) | undefined;
  settings: EmojiSettings;
}) {
  const [copyState, setCopyState] = useState(false);
  const [exportingFormats, setExportingFormats] = useState<
    Record<string, boolean>
  >({});
  const flight = useExportSingleFlight();

  useEffect(() => {
    if (!copyState) {
      return undefined;
    }

    const timeout = setTimeout(() => setCopyState(false), 1500);
    return () => clearTimeout(timeout);
  }, [copyState]);

  const copyText = async (): Promise<void> => {
    if (!mosaic?.text) {
      return;
    }

    try {
      await navigator.clipboard.writeText(mosaic.text);
      setCopyState(true);
    } catch (copyError) {
      console.error(copyError);
      onError?.(
        "Clipboard access failed. You can still download the TXT export.",
      );
    }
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

    setExportingFormats((current) => ({ ...current, [format]: true }));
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
      setExportingFormats((current) => ({ ...current, [format]: false }));
    }
  };

  return {
    copyState,
    copyText,
    downloadImage,
    downloadJson,
    downloadTxt,
    exportingFormats,
  };
}
