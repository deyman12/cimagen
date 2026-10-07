import { useEffect, useMemo, useRef, useState } from "react";
import {
  downloadBlob,
  exportCanvasToBlob,
} from "../../../shared/lib/exportImage.js";
import useClipboardCopy from "../../../shared/hooks/useClipboardCopy.js";
import useExportSingleFlight, {
  EXPORT_ALL,
} from "../../../shared/hooks/useExportSingleFlight.js";
import useResettableSettings from "../../../shared/hooks/useResettableSettings.js";
import {
  BLUEARCHIVE_EXPORT_FORMAT_OPTIONS,
  buildBlueArchiveClipboardBlob,
  buildBlueArchiveFilename,
  DEFAULT_BLUEARCHIVE_PARAM_SETTINGS,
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

/**
 * Not the shared `drawCanvasSurface`: this one returns quietly when the browser
 * gives no 2D context, where that one would throw (IN-03 item 3 census).
 */
function drawCanvasSurfaceIfContext(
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
  // PG-26 split: the tunables a Reset can put back live in the resettable
  // primitive; the user's own words (leftText/rightText) stay outside it so a
  // reset never deletes content, and they keep per-field editing only.
  const {
    settings: paramSettings,
    updateSetting: updateParam,
    resetSettings,
    isDirty: paramsDirty,
  } = useResettableSettings(DEFAULT_BLUEARCHIVE_PARAM_SETTINGS);
  const [leftText, setLeftText] = useState("Blue");
  const [rightText, setRightText] = useState("Archive");
  const settings: BlueArchiveLogoSettings = {
    ...paramSettings,
    leftText,
    rightText,
  };
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const exportCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const { copiedKey, copyImage } = useClipboardCopy<"copied">({
    onError: setError,
    resetMs: 1800,
  });

  useEffect(() => {
    return () => {
      if (debounceRef.current) {
        clearTimeout(debounceRef.current);
      }
    };
  }, []);

  useEffect(() => {
    let active = true;

    if (debounceRef.current) {
      clearTimeout(debounceRef.current);
    }

    // Raised before the timer, not inside it: the export card waits on this flag,
    // and the canvas still holds the previous composition during the debounce
    // (PG-35). The `active` closure below is what keeps a superseded render from
    // clearing it early or painting over the newer frame.
    setIsRendering(true);

    debounceRef.current = setTimeout(async () => {
      setError(null);

      try {
        const result = await renderBlueArchiveLogo({
          leftText,
          rightText,
          transparentMode: paramSettings.transparentMode,
          haloOffset: {
            x: paramSettings.decorationOffsetX,
            y: paramSettings.decorationOffsetY,
          },
          crossOffset: {
            x: paramSettings.decorationOffsetX,
            y: paramSettings.decorationOffsetY,
          },
        });

        if (!active) {
          return;
        }

        drawCanvasSurfaceIfContext(previewCanvasRef.current, result.previewCanvas);
        drawCanvasSurfaceIfContext(exportCanvasRef.current, result.exportCanvas);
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
  }, [
    leftText,
    rightText,
    paramSettings.decorationOffsetX,
    paramSettings.decorationOffsetY,
    paramSettings.transparentMode,
  ]);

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
    // The two content fields live outside the resettable object; routing keeps
    // the card's single `onUpdateSetting` edge while the reset still covers only
    // the parameters.
    if (key === "leftText") {
      setLeftText(value as BlueArchiveLogoSettings["leftText"]);
      return;
    }
    if (key === "rightText") {
      setRightText(value as BlueArchiveLogoSettings["rightText"]);
      return;
    }
    updateParam(
      key as keyof typeof DEFAULT_BLUEARCHIVE_PARAM_SETTINGS,
      value as BlueArchiveLogoSettings[keyof typeof DEFAULT_BLUEARCHIVE_PARAM_SETTINGS],
    );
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
      const blob = await buildBlueArchiveClipboardBlob(
        exportCanvasRef.current,
      );
      // A refused write arrives as the owner's sentence through onError; only a
      // failed encode reaches this catch, so this catch may not claim the
      // clipboard did something wrong.
      await copyImage("copied", blob);
    } catch (encodeError) {
      console.error(encodeError);
      setError("Failed to prepare the PNG for copying.");
    } finally {
      setExportingKey(null);
    }
  };

  return {
    error,
    exportCanvasRef,
    exportCard: {
      copyState: copiedKey,
      disabled: isRendering,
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
      canResetSettings: paramsDirty,
      onResetSettings: resetSettings,
      onUpdateSetting: updateSetting,
      settings,
    },
  };
}
