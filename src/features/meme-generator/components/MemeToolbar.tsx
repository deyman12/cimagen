import { Download, Loader2, Plus, Sticker, Upload } from "lucide-react";
import { IMAGE_EXPORT_FORMATS as EXPORT_FORMATS } from "../../../shared/lib/exportTypes.js";
import { HIDDEN_INPUT_STYLE } from "../../../shared/lib/hiddenInputStyle.js";
import ExportActionButton from "../../../shared/ui/ExportActionButton.tsx";
import type { MemeToolbarProps } from "../hooks/useMemeEditor.js";

export default function MemeToolbar({
  inputAccept,
  layerImageInputRef,
  isExporting,
  onAddTextLayer,
  onAddStickerLayer,
  onExport,
  onLayerInputChange,
  onOpenLayerImagePicker,
}: MemeToolbarProps) {
  return (
    <div
      className="rounded-xl border p-4"
      style={{
        borderColor: "var(--border-color)",
        backgroundColor: "var(--card-bg)",
      }}
    >
      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          onClick={onAddTextLayer}
          className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium cursor-pointer border-none"
          style={{
            backgroundColor: "var(--bg-tertiary)",
            color: "var(--text-primary)",
          }}
        >
          <Plus size={16} />
          Add Text Layer
        </button>

        <button
          type="button"
          onClick={onAddStickerLayer}
          className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium cursor-pointer border-none"
          style={{
            backgroundColor: "var(--bg-tertiary)",
            color: "var(--text-primary)",
          }}
        >
          <Sticker size={16} />
          Add Sticker
        </button>

        <button
          type="button"
          onClick={onOpenLayerImagePicker}
          className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium cursor-pointer border-none"
          style={{
            backgroundColor: "var(--bg-tertiary)",
            color: "var(--text-primary)",
          }}
        >
          <Upload size={16} />
          Upload Image Layer
        </button>

        {EXPORT_FORMATS.map(([format, label]) => (
          <ExportActionButton
            key={format}
            onClick={() => onExport(format)}
            disabled={isExporting}
          >
            {isExporting ? (
              <Loader2 size={16} className="animate-spin" />
            ) : (
              <Download size={16} />
            )}
            {label}
          </ExportActionButton>
        ))}
      </div>

      <input
        ref={layerImageInputRef}
        type="file"
        accept={inputAccept}
        style={HIDDEN_INPUT_STYLE}
        tabIndex={-1}
        aria-hidden="true"
        onChange={onLayerInputChange}
      />
    </div>
  );
}
