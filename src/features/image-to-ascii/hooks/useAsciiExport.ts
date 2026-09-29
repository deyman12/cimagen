import { useEffect, useState } from "react";
import {
  downloadAsciiImage,
  downloadAsciiText,
  type AsciiExportFormat,
  type AsciiResult,
  type AsciiSettings,
} from "../lib/index.js";
import useExportSingleFlight from "../../../shared/hooks/useExportSingleFlight.js";

/** In-flight flags keyed by export format; absent means "not exporting". */
export type AsciiExportFlags = Partial<Record<AsciiExportFormat, boolean>>;

export type AsciiExportViewModel = ReturnType<typeof useAsciiExport>;

export default function useAsciiExport({
  asciiResult,
  backgroundValue,
  settings,
  textColor,
}: {
  asciiResult: AsciiResult | null;
  backgroundValue: string;
  settings: AsciiSettings;
  textColor: string;
}) {
  const [copyState, setCopyState] = useState(false);
  const [exportingFormats, setExportingFormats] = useState<AsciiExportFlags>({});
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

    // NOTE (behavior freeze): no catch here, so a failed encode rejects the click
    // handler silently (the flag still resets in `finally`). Preserved, not fixed.
    setExportingFormats((current) => {
      const next = { ...current };
      next[format] = true;
      return next;
    });
    try {
      await downloadAsciiImage(asciiResult, format, {
        fontSize: settings.fontSize + 5,
        lineHeight: settings.lineHeight,
        padding: 26,
        colorful: settings.colorful,
        backgroundColor: backgroundValue,
        textColor,
      });
    } finally {
      flight.end(format);
      setExportingFormats((current) => {
        const next = { ...current };
        next[format] = false;
        return next;
      });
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
