import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useBeforeUnload } from "../../../shared/hooks/useBeforeUnload.js";
import { downloadCanvas } from "../../../shared/lib/exportImage.js";
import type { RenderTicket } from "../../../shared/lib/canvasUtils.js";
import useExportSingleFlight from "../../../shared/hooks/useExportSingleFlight.js";
import useImageFileInput from "../../../shared/hooks/useImageFileInput.js";
import usePerFormatExportFlag from "../../../shared/hooks/usePerFormatExportFlag.js";
import type { ImageFormat } from "../../../shared/lib/exportTypes.js";
import { getImageAcceptAttribute } from "../../../shared/lib/fileValidation.js";
import {
  COMBINE_MODES,
  combineSize,
  renderCombine,
  type CombineMode,
} from "../lib/beforeAfterRenderer.js";

export type BeforeAfterCombinerViewModel = ReturnType<
  typeof useBeforeAfterCombiner
>;
export type BeforeAfterPreviewCardProps =
  BeforeAfterCombinerViewModel["previewCard"];
export type BeforeAfterSettingsCardProps =
  BeforeAfterCombinerViewModel["settingsCard"];
export type BeforeAfterExportCardProps =
  BeforeAfterCombinerViewModel["exportCard"];

interface IntakeState {
  src: string | null;
  fileName: string;
  width: number;
  height: number;
}

const EMPTY_INTAKE: IntakeState = { src: null, fileName: "", width: 0, height: 0 };

export default function useBeforeAfterCombiner() {
  const [before, setBefore] = useState<IntakeState>(EMPTY_INTAKE);
  const [after, setAfter] = useState<IntakeState>(EMPTY_INTAKE);
  const [mode, setMode] = useState<CombineMode>("side-by-side");
  const [gap, setGap] = useState(16);
  const [background, setBackground] = useState("#111827");
  const [divider, setDivider] = useState(50);
  const [showLabels, setShowLabels] = useState(true);
  const [beforeLabel, setBeforeLabel] = useState("Before");
  const [afterLabel, setAfterLabel] = useState("After");
  const [isRendering, setIsRendering] = useState(false);
  const [isDirty, setIsDirty] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { exportingFormats, beginExport, endExport } = usePerFormatExportFlag();

  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const exportCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const flight = useExportSingleFlight();

  useBeforeUnload(isDirty);

  const measure = useCallback(
    (
      setIntake: React.Dispatch<React.SetStateAction<IntakeState>>,
      file: File,
      src: string | null,
    ) => {
      if (!src) {
        setIntake(EMPTY_INTAKE);
        return;
      }
      const image = new Image();
      image.onload = () =>
        setIntake({
          src,
          fileName: file.name,
          width: image.naturalWidth,
          height: image.naturalHeight,
        });
      image.onerror = () => setError("Failed to read one of those files.");
      image.src = src;
    },
    [],
  );

  const beforeInput = useImageFileInput({
    acceptPaste: true,
    onError: setError,
    onImage: (file, src) => measure(setBefore, file, src),
  });
  const afterInput = useImageFileInput({
    onError: setError,
    onImage: (file, src) => measure(setAfter, file, src),
  });

  const options = useMemo(
    () => ({
      mode,
      gap,
      background,
      divider,
      showLabels,
      beforeLabel,
      afterLabel,
    }),
    [mode, gap, background, divider, showLabels, beforeLabel, afterLabel],
  );

  const hasPair = Boolean(before.src && after.src);
  const outputSize = useMemo(
    () =>
      before.src
        ? combineSize(before.width, before.height, options)
        : null,
    [before, options],
  );

  const renderPreview = useCallback(
    async (ticket: RenderTicket) => {
      if (!previewCanvasRef.current || !before.src || !after.src) {
        if (ticket.active) setIsRendering(false);
        return;
      }
      setError(null);
      try {
        if (!ticket.active) return;
        await renderCombine(
          previewCanvasRef.current,
          before.src,
          after.src,
          options,
        );
      } catch (renderError) {
        console.error(renderError);
        setError(
          (renderError instanceof Error ? renderError.message : undefined) ||
            "Failed to render the combined preview.",
        );
      } finally {
        if (ticket.active) setIsRendering(false);
      }
    },
    [before.src, after.src, options],
  );

  useEffect(() => {
    if (!hasPair) {
      setIsRendering(false);
      return undefined;
    }
    setIsRendering(true);
    const ticket: RenderTicket = { active: true };
    const timer = setTimeout(() => {
      void renderPreview(ticket);
    }, 60);
    return () => {
      ticket.active = false;
      clearTimeout(timer);
    };
  }, [hasPair, renderPreview]);

  useEffect(() => {
    if (hasPair) setIsDirty(true);
  }, [hasPair, options]);

  const removeBefore = (): void => {
    setBefore(EMPTY_INTAKE);
    beforeInput.clearInput();
  };
  const removeAfter = (): void => {
    setAfter(EMPTY_INTAKE);
    afterInput.clearInput();
  };

  const handleExport = async (format: ImageFormat): Promise<void> => {
    const exportCanvas = exportCanvasRef.current;
    if (!before.src || !after.src || exportingFormats[format] || !exportCanvas)
      return;
    if (!flight.tryBegin(format)) return;
    beginExport(format);
    setError(null);
    try {
      await renderCombine(exportCanvas, before.src, after.src, options);
      await downloadCanvas(
        exportCanvas,
        "before-after",
        format,
        format === "webp" ? 0.9 : 0.92,
      );
      setIsDirty(false);
    } catch (exportError) {
      console.error(exportError);
      setError(
        (exportError instanceof Error ? exportError.message : undefined) ||
          `Failed to export ${format.toUpperCase()} image.`,
      );
    } finally {
      flight.end(format);
      endExport(format);
    }
  };

  return {
    exportCard: {
      disabled: !hasPair || isRendering,
      exportMetadata: [
        ["Before", before.src ? `${before.width} × ${before.height}` : "-"],
        ["After", after.src ? `${after.width} × ${after.height}` : "-"],
        [
          "Layout",
          COMBINE_MODES.find((entry) => entry.id === mode)?.label || "-",
        ],
        [
          "Canvas",
          outputSize ? `${outputSize.width} × ${outputSize.height}` : "-",
        ],
      ] as Array<[string, string]>,
      exportingFormats,
      onExport: handleExport,
    },
    hiddenExportCanvasRef: exportCanvasRef,
    pageState: { error },
    previewCard: {
      after,
      afterInputRef: afterInput.inputRef,
      before,
      beforeInputRef: beforeInput.inputRef,
      hasPair,
      inputAccept: getImageAcceptAttribute(),
      isRendering,
      onAfterDrop: afterInput.selectFile,
      onAfterInputChange: afterInput.onInputChange,
      onBeforeDrop: beforeInput.selectFile,
      onBeforeInputChange: beforeInput.onInputChange,
      onOpenAfterPicker: afterInput.open,
      onOpenBeforePicker: beforeInput.open,
      onRemoveAfter: removeAfter,
      onRemoveBefore: removeBefore,
      previewCanvasRef,
    },
    settingsCard: {
      afterLabel,
      background,
      beforeLabel,
      divider,
      gap,
      hasPair,
      mode,
      modes: COMBINE_MODES,
      showLabels,
      onAfterLabelChange: setAfterLabel,
      onBackgroundChange: setBackground,
      onBeforeLabelChange: setBeforeLabel,
      onDividerChange: setDivider,
      onGapChange: setGap,
      onModeChange: setMode,
      onShowLabelsChange: setShowLabels,
    },
  };
}
