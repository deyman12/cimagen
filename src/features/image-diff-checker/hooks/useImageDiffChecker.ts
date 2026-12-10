import { useEffect, useRef, useState } from "react";
import { useBeforeUnload } from "../../../shared/hooks/useBeforeUnload.js";
import useExportSingleFlight from "../../../shared/hooks/useExportSingleFlight.js";
import useImageFileInput from "../../../shared/hooks/useImageFileInput.js";
import {
  imageDataToCanvas,
  loadImageElement,
  resampleToSize,
  sourceToCanvas,
} from "../../../shared/lib/canvasUtils.js";
import {
  downloadCanvas,
  stripExtension,
} from "../../../shared/lib/exportImage.js";
import { getImageAcceptAttribute } from "../../../shared/lib/fileValidation.js";
import {
  DEFAULT_DIFF_THRESHOLD,
  computeDiff,
  type DiffResult,
} from "../lib/imageDiff.js";

export type ImageDiffCheckerViewModel = ReturnType<typeof useImageDiffChecker>;
export type ImageDiffPreviewCardProps = ImageDiffCheckerViewModel["previewCard"];
export type ImageDiffSettingsCardProps =
  ImageDiffCheckerViewModel["settingsCard"];
export type ImageDiffExportCardProps = ImageDiffCheckerViewModel["exportCard"];

interface PixelPair {
  before: ImageData;
  after: ImageData;
}

function readPixels(canvas: HTMLCanvasElement): ImageData {
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) throw new Error("Unable to acquire 2D canvas context.");
  return context.getImageData(0, 0, canvas.width, canvas.height);
}

export default function useImageDiffChecker() {
  const [beforeName, setBeforeName] = useState("");
  const [afterName, setAfterName] = useState("");
  const [beforeSrc, setBeforeSrc] = useState<string | null>(null);
  const [afterSrc, setAfterSrc] = useState<string | null>(null);
  const [threshold, setThreshold] = useState(DEFAULT_DIFF_THRESHOLD);
  const [result, setResult] = useState<DiffResult | null>(null);
  const [comparedSize, setComparedSize] = useState<{
    width: number;
    height: number;
  } | null>(null);
  const [afterNaturalSize, setAfterNaturalSize] = useState<{
    width: number;
    height: number;
  } | null>(null);
  const [isComparing, setIsComparing] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [isDirty, setIsDirty] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const pixelsRef = useRef<PixelPair | null>(null);
  const thresholdRef = useRef(threshold);
  thresholdRef.current = threshold;
  const flight = useExportSingleFlight();

  useBeforeUnload(isDirty);

  const beforeInput = useImageFileInput({
    acceptPaste: true,
    onError: setError,
    onFileAccepted: (file) => setBeforeName(file.name),
    onImage: (_file, src) => setBeforeSrc(src),
  });
  const afterInput = useImageFileInput({
    onError: setError,
    onFileAccepted: (file) => setAfterName(file.name),
    onImage: (_file, src) => setAfterSrc(src),
  });

  useEffect(() => {
    if (!beforeSrc || !afterSrc) {
      pixelsRef.current = null;
      setResult(null);
      setComparedSize(null);
      setAfterNaturalSize(null);
      return;
    }

    let superseded = false;
    setIsComparing(true);
    setError(null);

    (async () => {
      try {
        const beforeImage = await loadImageElement(beforeSrc);
        const afterImage = await loadImageElement(afterSrc);
        if (superseded) return;

        const width = beforeImage.naturalWidth;
        const height = beforeImage.naturalHeight;
        const beforeCanvas = await sourceToCanvas(beforeImage);
        const afterSource = await sourceToCanvas(afterImage);
        const afterCanvas =
          afterSource.width === width && afterSource.height === height
            ? afterSource
            : resampleToSize(afterSource, width, height);
        if (superseded) return;

        const pair: PixelPair = {
          before: readPixels(beforeCanvas),
          after: readPixels(afterCanvas),
        };
        pixelsRef.current = pair;
        setComparedSize({ width, height });
        setAfterNaturalSize({
          width: afterImage.naturalWidth,
          height: afterImage.naturalHeight,
        });
        setResult(computeDiff(pair.before, pair.after, thresholdRef.current));
        setIsDirty(true);
      } catch (compareError) {
        console.error(compareError);
        if (!superseded) {
          setResult(null);
          setError("One of the images could not be read for comparison.");
        }
      } finally {
        if (!superseded) setIsComparing(false);
      }
    })();

    return () => {
      superseded = true;
    };
  }, [beforeSrc, afterSrc]);

  // A threshold nudge re-runs the comparison over the cached pixels only;
  // the images are not decoded again.
  useEffect(() => {
    const pair = pixelsRef.current;
    if (!pair) return;
    setResult(computeDiff(pair.before, pair.after, threshold));
  }, [threshold]);

  const removeBefore = (): void => {
    setBeforeSrc(null);
    setBeforeName("");
    beforeInput.clearInput();
  };

  const removeAfter = (): void => {
    setAfterSrc(null);
    setAfterName("");
    afterInput.clearInput();
  };

  const handleExport = async (): Promise<void> => {
    if (!result || isExporting) return;
    if (!flight.tryBegin()) return;
    setIsExporting(true);
    setError(null);
    try {
      const canvas = imageDataToCanvas(result.imageData);
      await downloadCanvas(
        canvas,
        `${stripExtension(beforeName) || "image"}_diff`,
        "png",
      );
      setIsDirty(false);
    } catch (exportError) {
      console.error(exportError);
      setError(
        (exportError instanceof Error ? exportError.message : undefined) ||
          "Failed to export the diff image.",
      );
    } finally {
      flight.end();
      setIsExporting(false);
    }
  };

  const sizeMismatch =
    comparedSize !== null &&
    afterNaturalSize !== null &&
    (comparedSize.width !== afterNaturalSize.width ||
      comparedSize.height !== afterNaturalSize.height);
  const stats = result?.stats ?? null;

  return {
    exportCard: {
      disabled: !result || isComparing || isExporting,
      exportMetadata: [
        ["Before", beforeName || "-"],
        ["After", afterName || "-"],
        [
          "Changed",
          stats ? `${stats.changedPercent.toFixed(2)}%` : "-",
        ],
        ["Threshold", String(threshold)],
      ] as Array<[string, string]>,
      isExporting,
      onExport: handleExport,
    },
    pageState: { error },
    previewCard: {
      afterFileInputRef: afterInput.inputRef,
      afterName,
      afterSrc,
      beforeFileInputRef: beforeInput.inputRef,
      beforeName,
      beforeSrc,
      comparedSize,
      diffImageData: result?.imageData ?? null,
      hasAfter: afterSrc !== null,
      hasBefore: beforeSrc !== null,
      inputAccept: getImageAcceptAttribute(),
      isComparing,
      onAfterDrop: afterInput.selectFile,
      onAfterInputChange: afterInput.onInputChange,
      onBeforeDrop: beforeInput.selectFile,
      onBeforeInputChange: beforeInput.onInputChange,
      onOpenAfterPicker: afterInput.open,
      onOpenBeforePicker: beforeInput.open,
      onRemoveAfter: removeAfter,
      onRemoveBefore: removeBefore,
      stats,
    },
    settingsCard: {
      afterName,
      afterNaturalSize,
      beforeName,
      comparedSize,
      hasAfter: afterSrc !== null,
      hasBefore: beforeSrc !== null,
      onRemoveAfter: removeAfter,
      onRemoveBefore: removeBefore,
      onThresholdChange: setThreshold,
      sizeMismatch,
      threshold,
    },
  };
}
