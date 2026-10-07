import { useEffect, useRef, useState } from "react";
import {
  convertToSvg,
  usableSvgSize,
  type SvgConvertMode,
} from "../lib/svgConverter.js";
import { getImageAcceptAttribute } from "../../../shared/lib/fileValidation.js";
import { downloadBlob, stripExtension } from "../../../shared/lib/exportImage.js";
import useImageFileInput from "../../../shared/hooks/useImageFileInput.js";

export type SvgConverterViewModel = ReturnType<typeof useSvgConverter>;
export type SvgPreviewCardProps = SvgConverterViewModel["previewCard"];
export type SvgSettingsCardProps = SvgConverterViewModel["settingsCard"];
export type SvgExportCardProps = SvgConverterViewModel["exportCard"];

export default function useSvgConverter() {
  const [imageSrc, setImageSrc] = useState<string | null>(null);
  const [imageFilename, setImageFilename] = useState("");
  const [isDragging, setIsDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [svgOutput, setSvgOutput] = useState<string | null>(null);
  const [sourceCanvas, setSourceCanvas] =
    useState<HTMLCanvasElement | null>(null);
  const [mode, setMode] = useState<SvgConvertMode>("logo");
  const [colors, setColors] = useState(8);
  const [smoothing, setSmoothing] = useState(2);
  // B14: Detail is the tracer's contour floor; 10 = the pre-B14 full-detail
  // artifact (see `detailMinPoints`), so the default page renders what it
  // always rendered.
  const [detail, setDetail] = useState(10);
  const [width, setWidth] = useState(800);
  const [height, setHeight] = useState(600);
  const [fitToWidthHeight, setFitToWidthHeight] = useState(true);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Bump-to-supersede token: `convertToSvg` is synchronous, so the run has to
  // yield a frame to show its loading state, and that gap is where a newer
  // settings change can overtake it.
  const runIdRef = useRef(0);
  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    if (!sourceCanvas) {
      setSvgOutput(null);
      // PG-39: the flag is now raised by the effect, so this path has to put it
      // back down. An effect-set `true` that no timeout ever clears is a
      // permanently disabled button plus a permanently spinning overlay.
      setIsProcessing(false);
      return;
    }
    const runId = ++runIdRef.current;
    // PG-39: raised before the debounce. `disabled: !svgOutput` read the
    // *produced* string, so through all 250 ms it still held the previous
    // document and the button was open the whole time — measured 102-111 ms.
    setIsProcessing(true);
    debounceRef.current = setTimeout(async () => {
      // Without yielding, the flag flips back inside the same task and the
      // browser never paints the "Converting to SVG..." state (B8-3). The
      // second frame is what proves the first one was composited.
      await new Promise<void>((resolve) => {
        requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
      });
      if (runId !== runIdRef.current) return;
      try {
        setSvgOutput(
          convertToSvg(sourceCanvas, {
            mode,
            colors,
            smoothing,
            detail,
            width,
            height,
            fitToWidthHeight,
          }),
        );
        setError(null);
      } catch (err) {
        console.error(err);
        setError("Failed to convert image. Please try again.");
        setSvgOutput(null);
      } finally {
        if (runId === runIdRef.current) {
          setIsProcessing(false);
        }
      }
    }, 250);
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [
    sourceCanvas,
    mode,
    colors,
    smoothing,
    detail,
    width,
    height,
    fitToWidthHeight,
  ]);
  const fileInput = useImageFileInput({
      acceptPaste: true,
    onError: setError,
    onFileAccepted: (file) => setImageFilename(file.name),
    onImage: (_file, src) => {
      const img = new Image();
      img.onload = () => {
        setImageSrc(src || null);
        const canvas = document.createElement("canvas");
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          setError("Failed to read the file. Please try again.");
          return;
        }
        ctx.drawImage(img, 0, 0);
        setSourceCanvas(canvas);
        setWidth(img.width);
        setHeight(img.height);
      };
      img.src = src ?? "";
    },
  });
  const removeImage = (): void => {
    setImageSrc(null);
    setImageFilename("");
    setSourceCanvas(null);
    setSvgOutput(null);
    setError(null);
    fileInput.clearInput();
  };
  const handleExport = (): void => {
    if (!svgOutput) return;
    downloadBlob(
      new Blob([svgOutput], { type: "image/svg+xml" }),
      `${stripExtension(imageFilename)}.svg`,
    );
  };
  // The size the document will really declare. Guarding here rather than in the
  // field's state leaves typing alone — clamping the state rewrites what the user
  // typed (measured: typing "0.5" into a box the app had restored to "128" ends up
  // showing "128.5") — and the "Output" readout has to apply the same policy as the
  // converter so it cannot promise a size the file refuses.
  const declaredWidth = usableSvgSize(width, sourceCanvas?.width ?? width);
  const declaredHeight = usableSvgSize(height, sourceCanvas?.height ?? height);
  return {
    exportCard: {
      // The gate is flag-aware in the card (`SvgExportCard.tsx`:
      // `disabled || isProcessing`, which is also what swaps the label to
      // "Converting..."). PG-39's defect here was placement, not the expression.
      disabled: !svgOutput,
      exportMetadata: [
        ["Mode", mode],
        ["Colors", colors],
        ["Detail", detail],
        ["Output", svgOutput ? `${declaredWidth}×${declaredHeight}` : "-"],
      ] as Array<[string, string | number]>,
      isProcessing,
      onExport: handleExport,
    },
    pageState: { error },
    previewCard: {
      hasImage: Boolean(imageSrc),
      imageFilename,
      imageSrc,
      inputAccept: getImageAcceptAttribute(),
      isDragging,
      isProcessing,
      svgOutput,
      onImageInputChange: fileInput.onInputChange,
      onDragLeave: (e: React.DragEvent) => {
        e.preventDefault();
        setIsDragging(false);
      },
      onDragOver: (e: React.DragEvent) => {
        e.preventDefault();
        setIsDragging(true);
      },
      onDrop: (e: React.DragEvent) => {
        e.preventDefault();
        setIsDragging(false);
        fileInput.selectFile(e.dataTransfer.files?.[0] || null);
      },
      onOpenImagePicker: fileInput.open,
      onRemoveImage: removeImage,
      fileInputRef: fileInput.inputRef,
    },
    settingsCard: {
      colors,
      detail,
      fitToWidthHeight,
      height,
      mode,
      smoothing,
      width,
      onColorsChange: setColors,
      onDetailChange: setDetail,
      onFitToWidthHeightChange: setFitToWidthHeight,
      onHeightChange: setHeight,
      onModeChange: setMode,
      onSmoothingChange: setSmoothing,
      onWidthChange: setWidth,
    },
  };
}
