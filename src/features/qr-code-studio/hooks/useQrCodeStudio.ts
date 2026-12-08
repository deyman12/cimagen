import { useCallback, useEffect, useRef, useState } from "react";
import useImageFileInput from "../../../shared/hooks/useImageFileInput.js";
import { downloadCanvas } from "../../../shared/lib/exportImage.js";
import { loadImageElement } from "../../../shared/lib/canvasUtils.js";
import useExportSingleFlight from "../../../shared/hooks/useExportSingleFlight.js";
import { getImageAcceptAttribute } from "../../../shared/lib/fileValidation.js";
import { copyTextToClipboard } from "../../../shared/lib/clipboard.js";
import {
  QR_ERROR_LEVELS,
  decodeQrCode,
  isProbablyUrl,
  qrFilename,
  renderQrCode,
  type QrErrorLevel,
} from "../lib/qrStudio.js";

export type QrStudioMode = "create" | "scan";

export type ScanResult =
  | { status: "idle" }
  | { status: "found"; text: string }
  | { status: "not-found" };

export type QrCodeStudioViewModel = ReturnType<typeof useQrCodeStudio>;
export type QrStudioCardProps = QrCodeStudioViewModel["studioCard"];
export type QrSettingsCardProps = QrCodeStudioViewModel["settingsCard"];
export type QrExportCardProps = QrCodeStudioViewModel["exportCard"];
export type QrScanCardProps = QrCodeStudioViewModel["scanCard"];

/** Long edge cap for the decode pass, so a huge photo stays fast to scan. */
const SCAN_MAX_EDGE = 2000;

export default function useQrCodeStudio() {
  const [mode, setMode] = useState<QrStudioMode>("create");
  const [text, setText] = useState("");
  const [size, setSize] = useState(512);
  const [errorLevel, setErrorLevel] = useState<QrErrorLevel>("M");
  const [dark, setDark] = useState("#000000");
  const [light, setLight] = useState("#ffffff");
  const [isRendering, setIsRendering] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [scanImageName, setScanImageName] = useState("");
  const [scanResult, setScanResult] = useState<ScanResult>({ status: "idle" });
  const [isScanning, setIsScanning] = useState(false);
  const [copied, setCopied] = useState(false);

  const qrCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const scanCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const flight = useExportSingleFlight();

  // --- Create -------------------------------------------------------------
  useEffect(() => {
    const canvas = qrCanvasRef.current;
    if (mode !== "create" || !canvas) return undefined;
    if (!text.trim()) {
      setIsRendering(false);
      setError(null);
      return undefined;
    }
    setIsRendering(true);
    const timer = setTimeout(() => {
      void (async () => {
        try {
          await renderQrCode(canvas, text, {
            size,
            errorLevel,
            dark,
            light,
            margin: 2,
          });
          setError(null);
        } catch (renderError) {
          console.error(renderError);
          setError(
            "That text is too long for one QR code at this error-correction level. Shorten it or pick a lower level.",
          );
        } finally {
          setIsRendering(false);
        }
      })();
    }, 120);
    return () => clearTimeout(timer);
  }, [mode, text, size, errorLevel, dark, light]);

  const handleExport = async (): Promise<void> => {
    const canvas = qrCanvasRef.current;
    if (!canvas || !text.trim()) return;
    if (!flight.tryBegin("png")) return;
    setError(null);
    try {
      await downloadCanvas(canvas, qrFilename(text), "png");
    } catch (exportError) {
      console.error(exportError);
      setError("Failed to export the QR code PNG.");
    } finally {
      flight.end("png");
    }
  };

  // --- Scan ---------------------------------------------------------------
  const runScan = useCallback(async (src: string) => {
    const canvas = scanCanvasRef.current;
    if (!canvas) return;
    setIsScanning(true);
    try {
      const image = await loadImageElement(src);
      const scale = Math.min(
        1,
        SCAN_MAX_EDGE / Math.max(image.naturalWidth, image.naturalHeight),
      );
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
      const context = canvas.getContext("2d", { willReadFrequently: true });
      if (!context) throw new Error("Canvas is not available in this browser.");
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      const imageData = context.getImageData(0, 0, canvas.width, canvas.height);
      const decoded = decodeQrCode(imageData);
      setScanResult(
        decoded ? { status: "found", text: decoded } : { status: "not-found" },
      );
    } catch (scanError) {
      console.error(scanError);
      setScanResult({ status: "not-found" });
    } finally {
      setIsScanning(false);
    }
  }, []);

  const fileInput = useImageFileInput({
    onError: setError,
    onFileAccepted: (file) => setScanImageName(file.name),
    onImage: (_file, src) => {
      setCopied(false);
      if (src) void runScan(src);
    },
  });

  const handleCopyResult = async (): Promise<void> => {
    if (scanResult.status !== "found") return;
    const outcome = await copyTextToClipboard(scanResult.text);
    setCopied(outcome === "copied");
  };

  return {
    exportCard: {
      disabled: mode !== "create" || !text.trim() || isRendering,
      exportMetadata: [
        ["Content", text.trim() ? `${text.trim().slice(0, 42)}${text.length > 42 ? "…" : ""}` : "-"],
        ["Size", `${size} × ${size}`],
        ["Error correction", errorLevel],
      ] as Array<[string, string]>,
      onExport: handleExport,
    },
    pageState: { error },
    scanCard: {
      copied,
      isScanning,
      onCopyResult: handleCopyResult,
      result: scanResult,
      resultIsUrl: scanResult.status === "found" && isProbablyUrl(scanResult.text),
    },
    settingsCard: {
      dark,
      errorLevel,
      levels: QR_ERROR_LEVELS,
      light,
      onDarkChange: setDark,
      onErrorLevelChange: setErrorLevel,
      onLightChange: setLight,
      onSizeChange: setSize,
      size,
    },
    studioCard: {
      fileInputRef: fileInput.inputRef,
      inputAccept: getImageAcceptAttribute(),
      isRendering,
      isScanning,
      mode,
      onImageInputChange: fileInput.onInputChange,
      onModeChange: setMode,
      onOpenImagePicker: fileInput.open,
      onTextChange: setText,
      qrCanvasRef,
      scanCanvasRef,
      scanImageName,
      scanResult,
      text,
    },
  };
}
