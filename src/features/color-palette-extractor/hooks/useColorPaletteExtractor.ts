import { useEffect, useMemo, useRef, useState } from "react";
import {
  buildPaletteCssVariables,
  buildPaletteHexList,
  buildPaletteJson,
  createColorId,
  DEFAULT_PALETTE_SETTINGS,
  runPaletteExtraction,
  sampleImagePixels,
  sortPaletteColors,
  subscribePaletteWorkerCrash,
  terminatePaletteWorker,
  PALETTE_SORT_OPTIONS,
} from "../lib/index.js";
import type {
  PaletteExtractionResult,
  PaletteResult,
  PaletteSettings,
  PaletteSwatchWithId,
  SampledPixel,
} from "../lib/index.js";
import { getImageAcceptAttribute } from "../../../shared/lib/fileValidation.js";
import useImageFileInput from "../../../shared/hooks/useImageFileInput.js";
import usePaletteExport from "./usePaletteExport.js";
import usePaletteImageOverlay from "./usePaletteImageOverlay.js";
import usePaletteSelection from "./usePaletteSelection.js";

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
  const [rawResult, setRawResult] =
    useState<PaletteExtractionResult | null>(null);
  const [settings, setSettings] = useState<PaletteSettings>(
    DEFAULT_PALETTE_SETTINGS,
  );

  const imageMetaRef = useRef<{ width: number; height: number }>({
    width: 0,
    height: 0,
  });
  const sampledPixelsRef = useRef<SampledPixel[]>([]);

  // B4: the worker lifecycle (creation, crash recovery, rebuild) moved to the
  // shared createRequestWorker behind `runPaletteExtraction`. The crash channel
  // stays visible here because the old hand-rolled onerror cleared the result and
  // showed the message even when the worker died after answering (SEC-010).
  useEffect(
    () =>
      subscribePaletteWorkerCrash((message) => {
        setError(message);
        setRawResult(null);
        setIsProcessing(false);
      }),
    [],
  );

  useEffect(() => () => terminatePaletteWorker(), []);

  useEffect(() => {
    if (!imageSrc) {
      setRawResult(null);
      return;
    }

    // The shared client resolves every request it sent, so a run superseded by a
    // settings change has to be discarded here — that is what the old
    // `data.id !== requestIdRef.current` guard did at the message listener.
    let superseded = false;
    setIsProcessing(true);
    setError(null);

    sampleImagePixels(imageSrc, settings.sampleLimit)
      .then(({ width, height, pixels }) => {
        if (superseded) {
          return null;
        }
        imageMetaRef.current = { width, height };
        sampledPixelsRef.current = pixels;
        return runPaletteExtraction({
          pixels,
          colorCount: settings.colorCount,
        });
      })
      .then((extraction) => {
        if (superseded || extraction === null) {
          return;
        }
        setError(null);
        setRawResult(extraction);
        setIsProcessing(false);
      })
      .catch((processingError: unknown) => {
        if (superseded) {
          return;
        }
        console.error(processingError);
        setIsProcessing(false);
        setRawResult(null);
        setError(
          processingError instanceof Error && processingError.message
            ? processingError.message
            : "Failed to extract palette.",
        );
      });

    return () => {
      superseded = true;
    };
  }, [imageSrc, settings.colorCount, settings.sampleLimit]);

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

  const fileInput = useImageFileInput({
    onError: setError,
    onFileAccepted: (file) => setImageFilename(file.name),
    onImage: (_file, src) => setImageSrc(src),
  });
  const fileInputRef = fileInput.inputRef;

  const removeImage = (): void => {
    setImageSrc(null);
    setImageFilename("");
    setRawResult(null);
    setError(null);
    imageMetaRef.current = { width: 0, height: 0 };
    sampledPixelsRef.current = [];
    fileInput.clearInput();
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
        fileInput.selectFile(event.dataTransfer.files?.[0] || null);
      },
      // NOTE (behavior freeze): onFileSelect is forwarded by the hook but never
      // consumed by PalettePreviewCard (dead prop in the original). Kept on the
      // view model so the runtime contract is unchanged.
      onFileSelect: fileInput.selectFile,
      onImageInputChange: fileInput.onInputChange,
      onOpenImagePicker: fileInput.open,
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
