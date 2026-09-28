import { Copy, Download, Loader2, Plus } from "lucide-react";
import CreatorSelect from "../../../shared/ui/CreatorSelect.tsx";
import type { ImageFormat } from "../../../shared/lib/exportTypes.js";

export type WatermarkBatchExportPanelProps = {
  hasImage: boolean;
  imageCount: number;
  isExporting: boolean;
  format: ImageFormat;
  onFormatChange: (format: ImageFormat) => void;
  scaleMultiplier: number;
  onScaleChange: (scale: number) => void;
  quality: number;
  onQualityChange: (quality: number) => void;
  filePrefix: string;
  onPrefixChange: (prefix: string) => void;
  onAddImages: () => void;
  onExportSingle: () => void;
  onExportBatch: () => void;
};

/** Batch card: image queue, output format/scale/quality, rename prefix, exports. */
export default function WatermarkBatchExportPanel({
  hasImage,
  imageCount,
  isExporting,
  format,
  onFormatChange,
  scaleMultiplier,
  onScaleChange,
  quality,
  onQualityChange,
  filePrefix,
  onPrefixChange,
  onAddImages,
  onExportSingle,
  onExportBatch,
}: WatermarkBatchExportPanelProps) {
  return (
    <div
      className="rounded-xl border p-4 space-y-4"
      style={{
        borderColor: "var(--border-color)",
        backgroundColor: "var(--card-bg)",
        boxShadow: "var(--card-shadow)",
      }}
    >
      <p
        className="text-sm font-medium"
        style={{ color: "var(--text-secondary)" }}
      >
        Batch / Export
      </p>
      <button
        onClick={onAddImages}
        className="w-full flex items-center justify-center gap-2 px-4 py-2 rounded-lg text-sm font-medium cursor-pointer border"
        style={{
          borderColor: "var(--border-color)",
          backgroundColor: "var(--bg-tertiary)",
          color: "var(--text-secondary)",
        }}
      >
        <Plus size={16} /> Add images
      </button>
      <p
        className="text-xs m-0"
        style={{ color: "var(--text-tertiary)" }}
      >
        {imageCount
          ? `${imageCount} uploaded image${imageCount > 1 ? "s" : ""}`
          : "No images selected yet"}
      </p>

      <div className="grid grid-cols-2 gap-4">
        <div>
          <label
            className="block text-sm font-medium mb-2"
            style={{ color: "var(--text-secondary)" }}
          >
            Format
          </label>
          <CreatorSelect
            value={format}
            options={[
              { value: "png", label: "PNG" },
              { value: "jpg", label: "JPG" },
              { value: "webp", label: "WEBP" },
            ]}
            onChange={onFormatChange}
          />
        </div>
        <div>
          <label
            className="block text-sm font-medium mb-2"
            style={{ color: "var(--text-secondary)" }}
          >
            Scale
          </label>
          {/* NOTE (CreatorSelect<T extends string>): scaleMultiplier is
              numeric at runtime; coerced to string for the generic
              select and parsed back with Number() — behaviour identical
              to the original numeric-value select. */}
          <CreatorSelect
            value={String(scaleMultiplier)}
            options={[
              { value: "1", label: "1x" },
              { value: "2", label: "2x" },
              { value: "4", label: "4x" },
            ]}
            onChange={(value) => onScaleChange(Number(value))}
          />
        </div>
      </div>

      <div>
        <label
          className="block text-sm font-medium mb-2"
          style={{ color: "var(--text-secondary)" }}
        >
          Quality
        </label>
        <input
          type="range"
          min="0.5"
          max="1"
          step="0.01"
          value={quality}
          onChange={(event) => onQualityChange(Number(event.target.value))}
          className="w-full"
        />
      </div>

      <div>
        <label
          className="block text-sm font-medium mb-2"
          style={{ color: "var(--text-secondary)" }}
        >
          Rename Prefix
        </label>
        <input
          type="text"
          value={filePrefix}
          onChange={(event) => onPrefixChange(event.target.value)}
          className="w-full px-3 py-2 rounded-lg border outline-none"
          style={{
            borderColor: "var(--border-color)",
            backgroundColor: "var(--input-bg)",
            color: "var(--text-primary)",
          }}
        />
      </div>

      <div className="flex flex-wrap gap-3">
        <button
          onClick={onExportSingle}
          disabled={!hasImage || isExporting}
          className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium text-white cursor-pointer border-none disabled:opacity-50 disabled:cursor-not-allowed"
          style={{ backgroundColor: "var(--color-primary-600)" }}
        >
          {isExporting ? (
            <Loader2 size={16} className="animate-spin" />
          ) : (
            <Download size={16} />
          )}{" "}
          Export Image
        </button>
        <button
          onClick={onExportBatch}
          disabled={imageCount < 2 || isExporting}
          className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium cursor-pointer border-none disabled:opacity-50 disabled:cursor-not-allowed"
          style={{
            backgroundColor: "var(--bg-tertiary)",
            color: "var(--text-primary)",
          }}
        >
          <Copy size={16} /> Export ZIP
        </button>
      </div>
    </div>
  );
}
