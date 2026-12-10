import { useEffect, useMemo, useRef, useState } from "react";
import { useBeforeUnload } from "../../../shared/hooks/useBeforeUnload.js";
import {
  downloadBlob,
  downloadCanvas,
} from "../../../shared/lib/exportImage.js";
import useExportSingleFlight from "../../../shared/hooks/useExportSingleFlight.js";
import useResettableSettings from "../../../shared/hooks/useResettableSettings.js";
import {
  BARCODE_SYMBOLOGIES,
  DEFAULT_BARCODE_SETTINGS,
  barcodeFilename,
  barcodeSize,
  barcodeSvg,
  encodeBarcode,
  renderBarcodeCanvas,
  type BarcodeSettings,
  type BarcodeSymbology,
  type EncodedBarcode,
} from "../lib/barcode.js";

export type BarcodeGeneratorViewModel = ReturnType<typeof useBarcodeGenerator>;
export type BarcodeStudioCardProps = BarcodeGeneratorViewModel["studioCard"];
export type BarcodeSettingsCardProps =
  BarcodeGeneratorViewModel["settingsCard"];
export type BarcodeExportCardProps = BarcodeGeneratorViewModel["exportCard"];

type EncodeState =
  | { status: "empty" }
  | { status: "valid"; encoded: EncodedBarcode }
  | { status: "invalid"; message: string };

export default function useBarcodeGenerator() {
  const [text, setText] = useState("");
  const {
    settings,
    updateSetting,
    resetSettings,
    isDirty: settingsDirty,
  } = useResettableSettings(DEFAULT_BARCODE_SETTINGS);
  const [isExporting, setIsExporting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const flight = useExportSingleFlight();

  useBeforeUnload(text.trim().length > 0);

  const encodeState: EncodeState = useMemo(() => {
    if (!text.trim()) return { status: "empty" };
    try {
      return {
        status: "valid",
        encoded: encodeBarcode(text, settings.symbology),
      };
    } catch (encodeError) {
      return {
        status: "invalid",
        message:
          (encodeError as Error).message || "That text cannot be encoded.",
      };
    }
  }, [text, settings.symbology]);

  const encoded = encodeState.status === "valid" ? encodeState.encoded : null;

  useEffect(() => {
    const canvas = previewCanvasRef.current;
    if (!canvas || !encoded) return;
    try {
      renderBarcodeCanvas(canvas, encoded, settings);
    } catch (renderError) {
      console.error(renderError);
      setError(
        (renderError as Error).message || "Failed to render the barcode.",
      );
    }
  }, [encoded, settings]);

  const size = encoded ? barcodeSize(encoded, settings) : null;

  const updateSettings = (patch: Partial<BarcodeSettings>): void => {
    if (patch.symbology !== undefined) updateSetting("symbology", patch.symbology);
    if (patch.moduleWidth !== undefined)
      updateSetting("moduleWidth", patch.moduleWidth);
    if (patch.barHeight !== undefined) updateSetting("barHeight", patch.barHeight);
    if (patch.showText !== undefined) updateSetting("showText", patch.showText);
  };

  const handleExportPng = async (): Promise<void> => {
    const canvas = previewCanvasRef.current;
    if (!encoded || !canvas || isExporting) return;
    if (!flight.tryBegin("png")) return;
    setIsExporting(true);
    setError(null);
    try {
      renderBarcodeCanvas(canvas, encoded, settings);
      await downloadCanvas(
        canvas,
        barcodeFilename(encoded, settings.symbology),
        "png",
      );
    } catch (exportError) {
      console.error(exportError);
      setError(
        (exportError instanceof Error ? exportError.message : undefined) ||
          "Failed to export the barcode PNG.",
      );
    } finally {
      flight.end("png");
      setIsExporting(false);
    }
  };

  const handleExportSvg = async (): Promise<void> => {
    if (!encoded || isExporting) return;
    if (!flight.tryBegin("svg")) return;
    setIsExporting(true);
    setError(null);
    try {
      const svg = barcodeSvg(encoded, settings);
      downloadBlob(
        new Blob([svg], { type: "image/svg+xml" }),
        `${barcodeFilename(encoded, settings.symbology)}.svg`,
      );
    } catch (exportError) {
      console.error(exportError);
      setError(
        (exportError instanceof Error ? exportError.message : undefined) ||
          "Failed to export the barcode SVG.",
      );
    } finally {
      flight.end("svg");
      setIsExporting(false);
    }
  };

  return {
    exportCard: {
      disabled: !encoded || isExporting,
      exportMetadata: [
        ["Symbology", settings.symbology === "ean13" ? "EAN-13" : "CODE128"],
        ["Encodes", encoded?.text ?? "-"],
        ["Modules", encoded ? String(encoded.modules.length) : "-"],
        [
          "Size",
          size ? `${size.width} × ${size.height}px` : "-",
        ],
      ] as Array<[string, string]>,
      isExporting,
      onExportPng: handleExportPng,
      onExportSvg: handleExportSvg,
    },
    pageState: { error },
    settingsCard: {
      barHeight: settings.barHeight,
      canResetSettings: settingsDirty,
      moduleWidth: settings.moduleWidth,
      showText: settings.showText,
      onResetSettings: resetSettings,
      symbologies: BARCODE_SYMBOLOGIES,
      symbology: settings.symbology,
      onBarHeightChange: (value: number) =>
        updateSettings({ barHeight: value }),
      onModuleWidthChange: (value: number) =>
        updateSettings({ moduleWidth: value }),
      onShowTextChange: (value: boolean) => updateSettings({ showText: value }),
      onSymbologyChange: (value: BarcodeSymbology) =>
        updateSettings({ symbology: value }),
    },
    studioCard: {
      encodedText: encoded?.text ?? null,
      isValid: encodeState.status === "valid",
      previewCanvasRef,
      text,
      validationMessage:
        encodeState.status === "invalid" ? encodeState.message : null,
      onTextChange: setText,
    },
  };
}
