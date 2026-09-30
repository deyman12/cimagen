import { useEffect, useState } from "react";
import {
  downloadAsciiImage,
  downloadAsciiText,
  type AsciiExportFormat,
  type AsciiResult,
  type AsciiSettings,
} from "../lib/index.js";
import useExportSingleFlight from "../../../shared/hooks/useExportSingleFlight.js";
import usePerFormatExportFlag, {
  type PerFormatExportFlags,
} from "../../../shared/hooks/usePerFormatExportFlag.js";

/** In-flight flags keyed by export format; absent means "not exporting". */
export type AsciiExportFlags = PerFormatExportFlags<AsciiExportFormat>;

export type AsciiExportViewModel = ReturnType<typeof useAsciiExport>;

export default function useAsciiExport({
  asciiResult,
  backgroundValue,
  onError,
  settings,
  textColor,
}: {
  asciiResult: AsciiResult | null;
  backgroundValue: string;
  onError: (message: string | null) => void;
  settings: AsciiSettings;
  textColor: string;
}) {
  const [copyState, setCopyState] = useState(false);
  const {
    exportingFormats,
    beginExport,
    endExport,
  } = usePerFormatExportFlag<AsciiExportFormat>();
  const flight = useExportSingleFlight();

  useEffect(() => {
    if (!copyState) {
      return undefined;
    }

    const timeout = setTimeout(() => setCopyState(false), 1400);
    return () => clearTimeout(timeout);
  }, [copyState]);

  const copyText = async (): Promise<void> => {
    if (!asciiResult?.text) {
      return;
    }

    await navigator.clipboard.writeText(asciiResult.text);
    setCopyState(true);
  };

  const downloadText = (): void => {
    if (!asciiResult?.text) {
      return;
    }

    downloadAsciiText(asciiResult.text);
  };

  const downloadImage = async (format: AsciiExportFormat): Promise<void> => {
    if (!asciiResult || exportingFormats[format]) {
      return;
    }
    // `exportingFormats` is state; the flag for this format is still unset when
    // a second click arrives in the same task (B13).
    if (!flight.tryBegin(format)) return;

    beginExport(format);
    onError(null);

    try {
      await downloadAsciiImage(asciiResult, format, {
        fontSize: settings.fontSize + 5,
        lineHeight: settings.lineHeight,
        padding: 26,
        colorful: settings.colorful,
        backgroundColor: backgroundValue,
        textColor,
      });
    } catch (exportError) {
      // B13 froze this without a catch (the flag still reset in `finally`); C3
      // lifted the freeze so a failed encode reaches the page's error banner
      // instead of rejecting into the click handler unseen.
      console.error(exportError);
      onError(
        (exportError instanceof Error
          ? exportError.message
          : undefined) || "Failed to export ASCII image.",
      );
    } finally {
      flight.end(format);
      endExport(format);
    }
  };

  return {
    copyState,
    copyText,
    downloadImage,
    downloadText,
    exportingFormats,
  };
}
