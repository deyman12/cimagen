import { useEffect, useRef, useState } from "react";
import { convertToSvg, type SvgConvertMode } from "../lib/svgConverter.js";
import {
  getImageAcceptAttribute,
  isValidImage,
  isValidSize,
} from "../../../shared/lib/fileValidation.js";

function openFilePicker(input: HTMLInputElement | null): void {
  if (!input) return;
  if (typeof input.showPicker === "function") {
    try {
      input.showPicker();
      return;
    } catch {}
  }
  input.click();
}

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
  const [detail, setDetail] = useState(5);
  const [width, setWidth] = useState(800);
  const [height, setHeight] = useState(600);
  const [preserveAspectRatio, setPreserveAspectRatio] = useState(true);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    if (!sourceCanvas) {
      setSvgOutput(null);
      return;
    }
    debounceRef.current = setTimeout(() => {
      setIsProcessing(true);
      try {
        setSvgOutput(
          convertToSvg(sourceCanvas, {
            mode,
            colors,
            smoothing,
            detail,
            width,
            height,
            preserveAspectRatio,
          }),
        );
        setError(null);
      } catch (err) {
        console.error(err);
        setError("Failed to convert image. Please try again.");
        setSvgOutput(null);
      } finally {
        setIsProcessing(false);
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
    preserveAspectRatio,
  ]);
  const handleFileSelect = (file: File | null): void => {
    if (!file) return;
    if (!isValidImage(file)) {
      setError(
        "Please select a valid image file (JPEG, PNG, WebP, GIF, BMP, or SVG).",
      );
      return;
    }
    if (!isValidSize(file, 20)) {
      setError("Image is too large. Please use an image under 20MB.");
      return;
    }
    setError(null);
    setImageFilename(file.name);
    const reader = new FileReader();
    reader.onload = (e) => {
      const result =
        typeof e.target?.result === "string" ? e.target.result : "";
      const img = new Image();
      img.onload = () => {
        setImageSrc(result || null);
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
      img.src = result;
    };
    reader.onerror = () =>
      setError("Failed to read the file. Please try again.");
    reader.readAsDataURL(file);
  };
  const removeImage = (): void => {
    setImageSrc(null);
    setImageFilename("");
    setSourceCanvas(null);
    setSvgOutput(null);
    setError(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };
  const handleExport = (): void => {
    if (!svgOutput) return;
    const blob = new Blob([svgOutput], { type: "image/svg+xml" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${imageFilename.replace(/\.[^/.]+$/, "")}.svg`;
    a.click();
    URL.revokeObjectURL(url);
  };
  return {
    exportCard: {
      disabled: !svgOutput,
      exportMetadata: [
        ["Mode", mode],
        ["Colors", colors],
        ["Detail", detail],
        ["Output", svgOutput ? `${width}×${height}` : "-"],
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
      svgOutput,
      // NOTE (behavior freeze): the original hook never forwarded isProcessing to
      // previewCard, so the "Converting to SVG..." spinner is dead code in
      // SvgPreviewCard. Fixing it changes UX; logged, not fixed here.
      onImageInputChange: (
        e: React.ChangeEvent<HTMLInputElement>,
      ) => {
        handleFileSelect(e.target.files?.[0] || null);
        e.target.value = "";
      },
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
        handleFileSelect(e.dataTransfer.files?.[0] || null);
      },
      onOpenImagePicker: () => openFilePicker(fileInputRef.current),
      onRemoveImage: removeImage,
      fileInputRef,
    },
    settingsCard: {
      colors,
      detail,
      height,
      mode,
      preserveAspectRatio,
      smoothing,
      width,
      onColorsChange: setColors,
      onDetailChange: setDetail,
      onHeightChange: setHeight,
      onModeChange: setMode,
      onPreserveAspectRatioChange: setPreserveAspectRatio,
      onSmoothingChange: setSmoothing,
      onWidthChange: setWidth,
    },
  };
}
