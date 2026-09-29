import { useEffect, useMemo, useRef, useState } from "react";
import {
  downloadBlob,
  exportCanvasToBlob,
} from "../../../shared/lib/exportImage.js";
import useExportSingleFlight, {
  EXPORT_ALL,
} from "../../../shared/hooks/useExportSingleFlight.js";
import {
  BLUEARCHIVE_EXPORT_FORMAT_OPTIONS,
  buildBlueArchiveFilename,
  copyBlueArchiveCanvas,
  DEFAULT_HALO_OFFSET,
  prepareBlueArchiveExportCanvas,
  renderBlueArchiveLogo,
  type BlueArchiveExportFormat,
} from "../lib/index.js";

/** Text/position settings edited through the settings card. */
export type BlueArchiveLogoSettings = {
  decorationOffsetX: number;
  decorationOffsetY: number;
  leftText: string;
  rightText: string;
  transparentMode: boolean;
};

/** Identifier of the in-flight export action (format key or "copy"). */
export type BlueArchiveExportingKey = BlueArchiveExportFormat | "copy";

function drawCanvasSurface(
  target: HTMLCanvasElement | null,
  source: HTMLCanvasElement | null,
): void {
  if (!target || !source) {
    return;
  }

  const context = target.getContext("2d");

  if (!context) {
    return;
  }

  target.width = source.width;
  target.height = source.height;
  context.clearRect(0, 0, target.width, target.height);
  context.drawImage(source, 0, 0);
}

export type BlueArchiveLogoViewModel = ReturnType<typeof useBlueArchiveLogo>;
export type BlueArchiveLogoExportCardProps =
  BlueArchiveLogoViewModel["exportCard"];
export type BlueArchiveLogoPreviewCardProps =
  BlueArchiveLogoViewModel["previewCard"];
export type BlueArchiveLogoSettingsCardProps =
  BlueArchiveLogoViewModel["settingsCard"];

export default function useBlueArchiveLogo() {
  const [copyState, setCopyState] = useState<"copied" | null>(null);
  const [exportDimensions, setExportDimensions] = useState({
    width: 0,
    height: 0,
  });
  const [previewDimensions, setPreviewDimensions] = useState({
    width: 0,
    height: 0,
  });
  const [error, setError] = useState<string | null>(null);
  const [exportFormat, setExportFormat] =
    useState<BlueArchiveExportFormat>("png");
  const [exportingKey, setExportingKey] =
    useState<BlueArchiveExportingKey | null>(null);
  const [isRendering, setIsRendering] = useState(false);
  const [settings, setSettings] = useState<BlueArchiveLogoSettings>({
    decorationOffsetX: DEFAULT_HALO_OFFSET.x,
    decorationOffsetY: DEFAULT_HALO_OFFSET.y,
    leftText: "Blue",
    rightText: "Archive",
    transparentMode: false,
  });
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const exportCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const copyTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (debounceRef.current) {
        clearTimeout(debounceRef.current);
      }
      if (copyTimeoutRef.current) {
        clearTimeout(copyTimeoutRef.current);
      }
    };
  }, []);

  useEffect(() => {
    let active = true;

    if (debounceRef.current) {
      clearTimeout(debounceRef.current);
    }

    debounceRef.current = setTimeout(async () => {
      setIsRendering(true);
      setError(null);

      try {
        const result = await renderBlueArchiveLogo({
          leftText: settings.leftText,
          rightText: settings.rightText,
          transparentMode: settings.transparentMode,
          haloOffset: {
            x: settings.decorationOffsetX,
            y: settings.decorationOffsetY,
          },
          crossOffset: {
            x: settings.decorationOffsetX,
            y: settings.decorationOffsetY,
          },
        });

        if (!active) {
          return;
        }

        drawCanvasSurface(previewCanvasRef.current, result.previewCanvas);
        drawCanvasSurface(exportCanvasRef.current, result.exportCanvas);
        setPreviewDimensions({
          width: result.previewCanvas.width,
          height: result.previewCanvas.height,
        });
        setExportDimensions({
          width: result.exportCanvas.width,
          height: result.exportCanvas.height,
        });
      } catch (renderError) {
        console.error(renderError);

        if (!active) {
          return;
        }

        setError(
          renderError instanceof Error && renderError.message
            ? renderError.message
            : "Failed to render Blue Archive logo.",
        );
      } finally {
        if (active) {
          setIsRendering(false);
        }
      }
    }, 140);

    return () => {
      active = false;

      if (debounceRef.current) {
        clearTimeout(debounceRef.current);
      }
    };
  }, [settings]);

  const exportMetadata = useMemo<Array<[string, string]>>(
    () => [
      ["Left", settings.leftText || "-"],
      ["Right", settings.rightText || "-"],
      ["Transparent", settings.transparentMode ? "On" : "Off"],
      [
        "Size",
        exportDimensions.width
          ? `${exportDimensions.width} x ${exportDimensions.height}`
          : "-",
      ],
    ],
    [
      exportDimensions.height,
      exportDimensions.width,
      settings.leftText,
      settings.rightText,
      settings.transparentMode,
    ],
  );

  const updateSetting = <K extends keyof BlueArchiveLogoSettings>(
    key: K,
    value: BlueArchiveLogoSettings[K],
  ): void => {
    setSettings((current) => ({
      ...current,
      [key]: value,
    }));
  };

  const flight = useExportSingleFlight();

  const handleDownload = async (): Promise<void> => {
    if (!exportCanvasRef.current || exportingKey) {
      return;
    }
    // One flag for the whole card, so the download claims the global key.
    // `handleCopy` keeps its state guard: its artifact is the clipboard,
    // which the B13 census ruled out of class.
    if (!flight.tryBegin(EXPORT_ALL)) return;

    setExportingKey(exportFormat);
    setError(null);

    try {
      const canvas = prepareBlueArchiveExportCanvas(
        exportCanvasRef.current,
        exportFormat,
        settings.transparentMode,
      );
      const blob = await exportCanvasToBlob(
        canvas,
        exportFormat,
        exportFormat === "png" ? undefined : 0.92,
      );

      downloadBlob(blob, buildBlueArchiveFilename(exportFormat));
    } catch (exportError) {
      console.error(exportError);
      setError(
        exportError instanceof Error && exportError.message
          ? exportError.message
          : `Failed to export ${exportFormat.toUpperCase()} file.`,
      );
    } finally {
      flight.end(EXPORT_ALL);
      setExportingKey(null);
    }
  };

  const handleCopy = async (): Promise<void> => {
    if (!exportCanvasRef.current || exportingKey) {
      return;
    }

    setExportingKey("copy");
    setError(null);

    try {
      await copyBlueArchiveCanvas(exportCanvasRef.current);

      if (copyTimeoutRef.current) {
        clearTimeout(copyTimeoutRef.current);
      }

      setCopyState("copied");
      copyTimeoutRef.current = setTimeout(() => {
        setCopyState(null);
      }, 1800);
    } catch (copyError) {
      console.error(copyError);
      setError(
        copyError instanceof Error && copyError.message
          ? copyError.message
          : "Failed to copy PNG to clipboard.",
      );
    } finally {
      setExportingKey(null);
    }
  };

  return {
    error,
    exportCanvasRef,
    exportCard: {
      copyState,
      exportFormat,
      exportFormats: BLUEARCHIVE_EXPORT_FORMAT_OPTIONS,
      exportMetadata,
      exportingKey,
      onCopy: handleCopy,
      onDownload: handleDownload,
      onFormatChange: setExportFormat,
    },
    previewCard: {
      dimensions: previewDimensions,
      isRendering,
      previewCanvasRef,
      transparentMode: settings.transparentMode,
    },
    settingsCard: {
      onUpdateSetting: updateSetting,
      settings,
    },
  };
}
