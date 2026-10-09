import { Download, Loader2, Plus } from "lucide-react";
import { useId } from "react";
import CreatorSelect from "../../../shared/ui/CreatorSelect.tsx";
import ExportActionButton from "../../../shared/ui/ExportActionButton.tsx";
import RangeField from "../../../shared/ui/RangeField.tsx";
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
  // PG-36: the one hand-written caption left in this card labels a real input.
  const prefixFieldId = useId();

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
        Batch Export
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
          {/* PG-36: the caption goes through CreatorSelect, which now names its
              own trigger; a hand-written `<label>` beside the widget could only
              ever describe nothing. */}
          <CreatorSelect
            label="Format"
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
          {/* NOTE (CreatorSelect<T extends string>): scaleMultiplier is
              numeric at runtime; coerced to string for the generic
              select and parsed back with Number() — behaviour identical
              to the original numeric-value select. */}
          <CreatorSelect
            label="Scale"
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

      <RangeField
        label="Quality"
        min={0.5}
        max={1}
        step={0.01}
        stepControls
        value={quality}
        onChange={onQualityChange}
      />

      <div>
        <label
          htmlFor={prefixFieldId}
          className="block text-sm font-medium mb-2"
          style={{ color: "var(--text-secondary)" }}
        >
          Rename Prefix
        </label>
        <input
          id={prefixFieldId}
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
        <ExportActionButton
          onClick={onExportSingle}
          disabled={!hasImage || isExporting}
        >
          {isExporting ? (
            <Loader2 size={16} className="animate-spin" />
          ) : (
            <Download size={16} />
          )}
          Download Image
        </ExportActionButton>
        <ExportActionButton
          onClick={onExportBatch}
          disabled={imageCount < 2 || isExporting}
          tone="secondary"
        >
          <Download size={16} /> Download ZIP
        </ExportActionButton>
      </div>
    </div>
  );
}
