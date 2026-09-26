import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  buildPaletteCssVariables,
  buildPaletteHexList,
  buildPaletteJson,
  createColorId,
  createPaletteWorker,
  DEFAULT_PALETTE_SETTINGS,
  sampleImagePixels,
  sortPaletteColors,
  PALETTE_SORT_OPTIONS,
} from "../lib/index.js";
import type {
  PaletteColor,
  PaletteResult,
  PaletteSettings,
  PaletteSwatch,
  PaletteSwatchWithId,
  PaletteWorkerRequest,
  PaletteWorkerResponse,
  SampledPixel,
} from "../lib/index.js";
import {
  getImageAcceptAttribute,
  isValidImage,
  isValidSize,
} from "../../../shared/lib/fileValidation.js";
import usePaletteExport from "./usePaletteExport.js";
import usePaletteImageOverlay from "./usePaletteImageOverlay.js";
import usePaletteSelection from "./usePaletteSelection.js";

function openFilePicker(input: HTMLInputElement | null): void {
  if (!input) return;

  if (typeof input.showPicker === "function") {
    try {
      input.showPicker();
      return;
    } catch {
      // Fall through to click.
    }
  }

  input.click();
}

/** Worker success arm without the request id (what `rawResult` holds pre-id). */
type RawPaletteResult = {
  palette: PaletteSwatch[];
  average: PaletteColor;
  sampleCount: number;
};

export type ColorPaletteExtractorViewModel = ReturnType<
  typeof useColorPaletteExtractor
>;
export type PalettePreviewCardProps =
  ColorPaletteExtractorViewModel["previewCard"];
export type PaletteSettingsCardProps =
  ColorPaletteExtractorViewModel["settingsCard"];
export type PaletteExportCardProps =
  ColorPaletteExtractorViewModel["exportCard"];

export default function useColorPaletteExtractor() {
  const [imageSrc, setImageSrc] = useState<string | null>(null);
  const [imageFilename, setImageFilename] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [rawResult, setRawResult] = useState<RawPaletteResult | null>(null);
  const [settings, setSettings] = useState<PaletteSettings>(
    DEFAULT_PALETTE_SETTINGS,
  );

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const workerRef = useRef<Worker | null>(null);
  const requestIdRef = useRef<number>(0);
  const imageMetaRef = useRef<{ width: number; height: number }>({
    width: 0,
    height: 0,
  });
  const sampledPixelsRef = useRef<SampledPixel[]>([]);

  const handleWorkerMessage = useCallback(
    (event: MessageEvent<PaletteWorkerResponse>) => {
      const data = event.data;

      if (data.id !== requestIdRef.current) {
        return;
      }

      if ("error" in data) {
        setError(data.error);
        setRawResult(null);
      } else {
        setError(null);
        setRawResult({
          palette: data.palette,
          average: data.average,
          sampleCount: data.sampleCount,
        });
      }

      setIsProcessing(false);
    },
    [],
  );

  // SEC-010: a crashed worker used to leave `isProcessing` stuck forever because
  // `onerror` was never wired. Reject the in-flight request and drop the worker;
  // the next request rebuilds it via ensureWorker().
  const ensureWorker = useCallback((): Worker => {
    if (!workerRef.current) {
      const worker = createPaletteWorker();
      worker.onmessage = handleWorkerMessage;
      worker.onerror = (event: ErrorEvent) => {
        setError(event.message || "Palette worker crashed.");
        setRawResult(null);
        setIsProcessing(false);
        worker.terminate();
        workerRef.current = null;
      };
      workerRef.current = worker;
    }
    return workerRef.current;
  }, [handleWorkerMessage]);

  useEffect(() => {
    ensureWorker();

    return () => {
      workerRef.current?.terminate();
      workerRef.current = null;
    };
  }, [ensureWorker]);

  useEffect(() => {
    // Deliberately NOT guarded on workerRef: after SEC-010 drops a crashed
    // worker, the next request must reach ensureWorker() below to rebuild it.
    if (!imageSrc) {
      setRawResult(null);
      return;
    }

    const nextRequestId = requestIdRef.current + 1;
    requestIdRef.current = nextRequestId;
    setIsProcessing(true);
    setError(null);

    sampleImagePixels(imageSrc, settings.sampleLimit)
      .then(({ width, height, pixels }) => {
        imageMetaRef.current = { width, height };
        sampledPixelsRef.current = pixels;
        const request = {
          id: nextRequestId,
          pixels,
          colorCount: settings.colorCount,
        } satisfies PaletteWorkerRequest;
        ensureWorker().postMessage(request);
      })
      .catch((processingError: unknown) => {
        console.error(processingError);
        setIsProcessing(false);
        setRawResult(null);
        setError(
          processingError instanceof Error && processingError.message
            ? processingError.message
            : "Failed to extract palette.",
        );
      });
  }, [imageSrc, settings.colorCount, settings.sampleLimit, ensureWorker]);

  const result = useMemo<PaletteResult | null>(() => {
    if (!rawResult) {
      return null;
    }

    const sortedPalette: PaletteSwatchWithId[] = sortPaletteColors(
      rawResult.palette,
      settings.sortMode,
    ).map((color, index) => ({
      ...color,
      id: createColorId(color, index),
    }));

    return {
      ...rawResult,
      palette: sortedPalette,
    };
  }, [rawResult, settings.sortMode]);

  const selection = usePaletteSelection(result?.palette || []);
  const overlay = usePaletteImageOverlay({
    palette: result?.palette || [],
    sampledPixels: sampledPixelsRef.current,
    selectedColorId: selection.selectedColorId,
  });
  const exportActions = usePaletteExport({ onError: setError });

  const paletteHexList = useMemo(() => buildPaletteHexList(result), [result]);
  const cssVariables = useMemo(
    () => buildPaletteCssVariables(result),
    [result],
  );
  const jsonExport = useMemo(
    () => buildPaletteJson(result, imageMetaRef.current, imageFilename),
    [result, imageFilename],
  );

  const handleFileSelect = (file: File | null): void => {
    if (!file) {
      return;
    }

    if (!isValidImage(file)) {
      setError("Please select a valid image file (PNG, JPG, or WEBP).");
      return;
    }

    if (!isValidSize(file, 20)) {
      setError("Image is too large. Please use an image under 20MB.");
      return;
    }

    setError(null);
    setImageFilename(file.name);

    const reader = new FileReader();
    reader.onload = (event) => {
      // readAsDataURL always yields a string result; the guard narrows it and
      // preserves the original `|| null` fallback semantics.
      const result_ = event.target?.result;
      setImageSrc(typeof result_ === "string" ? result_ : null);
    };
    reader.onerror = () => {
      setError("Failed to read the file. Please try again.");
    };
    reader.readAsDataURL(file);
  };

  const handleImageInputChange = (
    event: React.ChangeEvent<HTMLInputElement>,
  ): void => {
    handleFileSelect(event.target.files?.[0] || null);
    event.target.value = "";
  };

  const removeImage = (): void => {
    setImageSrc(null);
    setImageFilename("");
    setRawResult(null);
    setError(null);
    imageMetaRef.current = { width: 0, height: 0 };
    sampledPixelsRef.current = [];
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const selectedColor = useMemo<PaletteSwatchWithId | null>(
    () =>
      result?.palette.find(
        (color) => color.id === selection.selectedColorId,
      ) || null,
    [result, selection.selectedColorId],
  );

  return {
    error,
    exportCard: {
      copyState: exportActions.copyState,
      cssVariables,
      hasPalette: Boolean(result),
      jsonExport,
      metadata: [
        ["Colors", result?.palette.length || "-"],
        ["Samples", result?.sampleCount?.toLocaleString() || "-"],
        ["Average", result?.average?.hex || "-"],
        ["Sort", settings.sortMode],
      ] as Array<[string, string | number]>,
      onCopyCss: () => exportActions.copyText(cssVariables, "css"),
      onCopyHex: () => exportActions.copyText(paletteHexList, "hex"),
      onDownloadJson: () => exportActions.downloadText(jsonExport, "json"),
      onDownloadTxt: () => exportActions.downloadText(paletteHexList, "txt"),
    },
    previewCard: {
      hasImage: Boolean(imageSrc),
      imageFilename,
      imageSrc,
      inputAccept: getImageAcceptAttribute(),
      isDragging,
      isProcessing,
      onDragLeave: () => setIsDragging(false),
      onDragOver: (event: React.DragEvent) => {
        event.preventDefault();
        setIsDragging(true);
      },
      onDrop: (event: React.DragEvent) => {
        event.preventDefault();
        setIsDragging(false);
        handleFileSelect(event.dataTransfer.files?.[0] || null);
      },
      // NOTE (behavior freeze): onFileSelect is forwarded by the hook but never
      // consumed by PalettePreviewCard (dead prop in the original). Kept on the
      // view model so the runtime contract is unchanged.
      onFileSelect: handleFileSelect,
      onImageInputChange: handleImageInputChange,
      onOpenImagePicker: () => openFilePicker(fileInputRef.current),
      onRemoveImage: removeImage,
      overlay: overlay.selectedOverlay,
      fileInputRef,
      result,
      selectedColor,
      selectedColorId: selection.selectedColorId,
      copiedColorId: selection.copiedColorId,
      onSelectColor: selection.setSelectedColorId,
      onCopyColor: async (hex: string, colorId: string) => {
        try {
          await navigator.clipboard.writeText(hex);
          selection.setCopiedColorId(colorId);
        } catch (copyError) {
          console.error(copyError);
          setError(
            "Clipboard access failed. You can still use the export actions on the right.",
          );
        }
      },
      showPercentages: settings.showPercentages,
    },
    settingsCard: {
      averageColor: result?.average?.hex || null,
      selectedColorHex: selectedColor?.hex || null,
      settings,
      sortOptions: PALETTE_SORT_OPTIONS,
      onUpdateSetting: <K extends keyof PaletteSettings>(
        key: K,
        value: PaletteSettings[K],
      ) => {
        // Cast keeps the generic computed-key spread from widening; runtime
        // behavior is the original shallow merge.
        setSettings(
          (current) => ({ ...current, [key]: value }) as PaletteSettings,
        );
      },
    },
  };
}
