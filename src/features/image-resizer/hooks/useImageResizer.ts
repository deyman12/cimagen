import { useCallback, useMemo, useRef, useState, type ReactNode } from "react";
import { loadImageElement } from "../../../shared/lib/canvasUtils.js";
import { downloadBlob } from "../../../shared/lib/exportImage.js";
import {
  bytesLabel,
  getImageAcceptAttribute,
  validateImageFiles,
} from "../../../shared/lib/fileValidation.js";
import { openFilePicker } from "../../../shared/lib/filePicker.js";
import { IMAGE_EXPORT_FORMATS, type ImageFormat } from "../../../shared/lib/exportTypes.js";
import useExportSingleFlight from "../../../shared/hooks/useExportSingleFlight.js";
import usePerFormatExportFlag from "../../../shared/hooks/usePerFormatExportFlag.js";
import useResettableSettings from "../../../shared/hooks/useResettableSettings.js";
import {
  CUSTOM_PRESET_ID,
  findPreset,
  MAX_PERCENT,
  MAX_DIMENSION,
  MIN_PERCENT,
  MIN_DIMENSION,
  RESIZE_PRESETS,
  formatSize,
  resolveTargetSize,
  type ResizeMode,
  type ResizeSettings,
  type ResolvedSize,
  type SourceSize,
} from "../lib/resizeMath.js";
import {
  ResizeCancelledError,
  resizeItemsToZip,
  type ItemOutcome,
  type ResizeBatchProgress,
  type ResizeQueueItem,
} from "../lib/resizeBatch.js";

/**
 * EX-02: the resizer's queue and the one ZIP it writes.
 *
 * Three decisions in this file come from measurement rather than from the shape
 * of the code, and each is recorded in `reports/104`:
 *
 * - The queue is **not** built on `useImageFileInput`. That hook selects one file
 *   (`selectFile(event.target.files?.[0] …)`), and a batch intake has to keep the
 *   rest. Watermark's base-image queue and `pdf-converter`'s page list already
 *   stand outside the hook for the same reason; this is the third, which is the
 *   evidence the shared fold needs, so it is opened as its own roadmap row
 *   instead of being invented here. One consequence is unavoidable: the paste door
 *   is owned by that hook and by nothing else, so `/image-resizer` has no paste
 *   intake. Refusing it is the ledger's rule, not an oversight — see
 *   `tests/unit/paste-single-source.test.ts`.
 * - Validation goes through `validateImageFiles`, the shared batch validator, so
 *   the file-input census sees no new hand-rolled predicate.
 * - Each file's dimensions are measured on the way in with `loadImageElement`,
 *   which is the shared primitive for that. The batch itself re-decodes every
 *   file, so a row that never measured can still be resized; the measured number
 *   is what the queue *promises*, and the file name in the ZIP is what it got.
 */

export type ResizeRowStatus = "reading" | "ready" | "unreadable";

export type ResizeRow = {
  id: string;
  file: File;
  name: string;
  bytes: number;
  status: ResizeRowStatus;
  /** The natural size, or `null` while it is being measured (and if it failed). */
  source: SourceSize | null;
  /** The last run's verdict for this file: the entry it wrote, or why it skipped. */
  note: string | null;
};

/** A queue row plus the target the current settings give *that* file. */
export type ResizePlannedRow = ResizeRow & { target: ResolvedSize | null };

export type LastResizeRun = {
  files: number;
  skipped: number;
  bytes: number;
  format: string;
};

const DEFAULT_RESIZE_SETTINGS: ResizeSettings = {
  mode: "pixels",
  width: 1080,
  height: 720,
  percent: 50,
  lockAspect: true,
  presetId: CUSTOM_PRESET_ID,
};

export type ImageResizerViewModel = ReturnType<typeof useImageResizer>;
export type ResizerQueueCardProps = ImageResizerViewModel["queueCard"];
export type ResizerSettingsCardProps =
  ImageResizerViewModel["settingsCard"];
export type ResizerExportCardProps = ImageResizerViewModel["exportCard"];

function archiveName(count: number, format: string): string {
  return `resized-${count} ${count === 1 ? "image" : "images"}.${format}.zip`;
}

export default function useImageResizer() {
  const { exportingFormats, beginExport, endExport } = usePerFormatExportFlag();
  const flight = useExportSingleFlight();
  const [rows, setRows] = useState<ResizeRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [job, setJob] = useState<ResizeBatchProgress | null>(null);
  const [lastRun, setLastRun] = useState<LastResizeRun | null>(null);
  const { settings, setSettings, updateSetting, resetSettings, isDirty } =
    useResettableSettings<ResizeSettings>(DEFAULT_RESIZE_SETTINGS);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const rowId = useRef(0);
  // A newer export (or a clear) bumps the id; an older run checks it before it
  // reports progress or downloads, so the last click owns the surface.
  const jobId = useRef(0);

  const isRunning =
    job !== null || Object.values(exportingFormats).some((flag) => flag === true);

  const addFiles = useCallback(
    async (files: FileList | File[] | null | undefined): Promise<void> => {
      if (!files?.length) return;

      const validation = validateImageFiles(files);
      if (!validation.valid) {
        setError(validation.errors.join(" "));
        return;
      }
      setError(null);

      const list = Array.from(files);
      const added = list.map((file) => {
        rowId.current += 1;
        return {
          id: `r${rowId.current}`,
          file,
          name: file.name,
          bytes: file.size,
          status: "reading" as ResizeRowStatus,
          source: null,
          note: null,
        } satisfies ResizeRow;
      });
      setRows((current) => [...current, ...added]);

      for (const row of added) {
        try {
          const image = await loadImageElement(row.file);
          const source = {
            width: image.naturalWidth,
            height: image.naturalHeight,
          };
          setRows((current) =>
            current.map((entry) =>
              entry.id === row.id
                ? {
                    ...entry,
                    status:
                      source.width > 0 && source.height > 0
                        ? "ready"
                        : "unreadable",
                    source,
                  }
                : entry,
            ),
          );
        } catch {
          setRows((current) =>
            current.map((entry) =>
              entry.id === row.id ? { ...entry, status: "unreadable" } : entry,
            ),
          );
        }
      }
    },
    [],
  );

  const removeRow = useCallback((id: string): void => {
    setRows((current) => current.filter((row) => row.id !== id));
  }, []);

  const clearRows = useCallback((): void => {
    jobId.current += 1;
    setRows([]);
    setJob(null);
    setLastRun(null);
    setError(null);
    if (inputRef.current) {
      inputRef.current.value = "";
    }
  }, []);

  const plannedRows = useMemo<ResizePlannedRow[]>(
    () =>
      rows.map((row) => ({
        ...row,
        target: row.source
          ? resolveTargetSize(row.source, settings)
          : null,
      })),
    [rows, settings],
  );

  const exportable = useMemo(
    () => plannedRows.filter((row) => row.status !== "unreadable"),
    [plannedRows],
  );
  /** Rows the intake could not measure; they are never offered to the batch. */
  const unreadableCount = plannedRows.length - exportable.length;
  /**
   * Rows that will be skipped *during* the run because this settings object puts
   * their target past the measured bound. They stay queued on purpose: the ZIP
   * still carries the rest, and the row names the refusal.
   */
  const refusedCount = useMemo(
    () => plannedRows.filter((row) => row.target?.refusal).length,
    [plannedRows],
  );

  const handleExport = (format: string): void => {
    if (!exportable.length || !flight.tryBegin(format)) return;

    beginExport(format);
    const claim = ++jobId.current;
    const items: ResizeQueueItem[] = exportable.map((row) => ({
      id: row.id,
      file: row.file,
      name: row.name,
      source: row.source,
    }));

    void (async () => {
      try {
        const result = await resizeItemsToZip(items, {
          format: format as ImageFormat,
          settings,
          onProgress: (progress) => {
            if (jobId.current === claim) setJob(progress);
          },
          shouldCancel: () => jobId.current !== claim,
        });
        if (jobId.current !== claim) return;

        const written = result.outcomes.filter(
          (outcome: ItemOutcome) => outcome.status === "done",
        );
        setRows((current) =>
          current.map((row) => {
            const outcome = result.outcomes.find(
              (candidate) => candidate.id === row.id,
            );
            if (!outcome) return row;
            return {
              ...row,
              note:
                outcome.status === "done"
                  ? `Wrote ${outcome.filename}`
                  : outcome.message,
            };
          }),
        );

        // A queue where every row was refused is not a delivery: an empty ZIP
        // would announce a download that contains nothing.
        if (written.length > 0) {
          downloadBlob(
            result.blob,
            archiveName(written.length, format as ImageFormat),
          );
          setLastRun({
            files: written.length,
            skipped: result.outcomes.length - written.length,
            bytes: result.blob.size,
            format,
          });
        }

        const firstFailure = result.outcomes.find(
          (outcome: ItemOutcome) => outcome.status === "failed",
        );
        if (firstFailure?.message) {
          setError(
            written.length === 0
              ? firstFailure.message
              : `${firstFailure.message}. The rest were written.`,
          );
        }
      } catch (err) {
        if (jobId.current !== claim || err instanceof ResizeCancelledError) return;
        setError(
          err instanceof Error ? err.message : "Resize failed. Please try again.",
        );
      } finally {
        flight.end(format);
        endExport(format);
        if (jobId.current === claim) setJob(null);
      }
    })();
  };

  const applyPreset = (presetId: string): void => {
    const preset = findPreset(presetId);
    if (preset) {
      // A preset is an exact pair, and a locked resolver would ignore the height.
      setSettings((current) => ({
        ...current,
        mode: "pixels",
        width: preset.width,
        height: preset.height,
        lockAspect: false,
        presetId: preset.id,
      }));
      return;
    }
    setSettings((current) => ({ ...current, presetId: CUSTOM_PRESET_ID }));
  };

  const writeNumber = (key: "width" | "height" | "percent", value: number): void => {
    setSettings((current) => ({
      ...current,
      [key]: value,
      presetId: CUSTOM_PRESET_ID,
    }));
  };

  const targetSummary =
    settings.mode === "percent"
      ? `${settings.percent} % of each source`
      : settings.lockAspect
        ? `${settings.width} px wide, each shape kept`
        : formatSize({ width: settings.width, height: settings.height });

  const exportMetadata = useMemo<Array<[string, ReactNode]>>(
    () => [
      [
        "Status",
        exportable.length === 0
          ? "Waiting"
          : isRunning
            ? "Resizing"
            : refusedCount > 0 || unreadableCount > 0
              ? "Partial"
              : "Ready",
      ],
      [
        "Files",
        exportable.length
          ? `${exportable.length} queued${refusedCount ? `, ${refusedCount} skipped` : ""}`
          : "-",
      ],
      ["Target", exportable.length ? targetSummary : "-"],
      [
        "Longest side",
        `at most ${MAX_DIMENSION} px`,
      ],
      [
        "Last archive",
        lastRun
          ? `${lastRun.files} ${lastRun.format.toUpperCase()}, ${bytesLabel(lastRun.bytes)}`
          : "-",
      ],
    ],
    [
      exportable.length,
      isRunning,
      lastRun,
      refusedCount,
      targetSummary,
      unreadableCount,
    ],
  );

  return {
    error,
    queueCard: {
      exportableCount: exportable.length,
      fileInputRef: inputRef,
      hasFiles: rows.length > 0,
      inputAccept: getImageAcceptAttribute(),
      isRunning,
      refusedCount,
      unreadableCount,
      onAddFiles: addFiles,
      onClearAll: clearRows,
      onOpenPicker: (): void => openFilePicker(inputRef.current),
      onRemoveRow: removeRow,
      onRowsChange: (event: React.ChangeEvent<HTMLInputElement>): void => {
        void addFiles(event.target.files);
        // Same reset `pdf-converter` and the watermark queue keep for their own
        // multi-file pickers: the shared hook owns the single-file version.
        event.target.value = "";
      },
      rows: plannedRows,
      targetSummary,
    },
    settingsCard: {
      bounds: {
        maxDimension: MAX_DIMENSION,
        maxPercent: MAX_PERCENT,
        minDimension: MIN_DIMENSION,
        minPercent: MIN_PERCENT,
      },
      canResetSettings: isDirty,
      onHeightChange: (value: number) => writeNumber("height", value),
      onLockChange: (locked: boolean) => updateSetting("lockAspect", locked),
      onModeChange: (mode: ResizeMode) => updateSetting("mode", mode),
      onPercentChange: (value: number) => writeNumber("percent", value),
      onPresetChange: applyPreset,
      onResetSettings: resetSettings,
      onWidthChange: (value: number) => writeNumber("width", value),
      presets: RESIZE_PRESETS,
      settings,
    },
    exportCard: {
      disabled: exportable.length === 0 || isRunning,
      exportFormats: IMAGE_EXPORT_FORMATS,
      exportMetadata,
      exportingFormats,
      hasFiles: exportable.length > 0,
      isRunning,
      job,
      onExport: handleExport,
      refusedCount,
      unreadableCount,
    },
  };
}
