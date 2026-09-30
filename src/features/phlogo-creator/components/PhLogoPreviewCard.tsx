import { Loader2, Type } from "lucide-react";
import type { PhLogoPreviewCardProps } from "../hooks/usePhLogoCreator.js";
import CreatorPreviewHeader from "../../../shared/ui/CreatorPreviewHeader.tsx";
import useAnnounceStatus from "../../../shared/hooks/useAnnounceStatus.js";

export default function PhLogoPreviewCard({
  hasContent,
  isRendering,
  previewCanvasRef,
}: PhLogoPreviewCardProps) {
  useAnnounceStatus(isRendering, "Processing...");
  return (
    <div
      className="rounded-xl border overflow-hidden relative"
      style={{
        borderColor: "var(--border-color)",
        boxShadow: "var(--card-shadow)",
        backgroundColor: "var(--card-bg)",
      }}
    >
      <CreatorPreviewHeader title="Preview" />
      {hasContent ? (
        <canvas ref={previewCanvasRef} className="w-full h-auto block" />
      ) : (
        <div
          className="flex flex-col items-center justify-center py-24"
          style={{ backgroundColor: "var(--bg-tertiary)" }}
        >
          <Type
            size={48}
            style={{ color: "var(--text-tertiary)" }}
            className="mb-3 opacity-40"
          />
          <p className="text-sm m-0" style={{ color: "var(--text-tertiary)" }}>
            Enter both texts to see preview
          </p>
        </div>
      )}
      {isRendering && (
        <div
          className="absolute inset-0 flex items-center justify-center"
          style={{ backgroundColor: "rgba(15,23,42,0.18)" }}
        >
          <Loader2
            size={24}
            className="animate-spin"
            style={{ color: "#fff" }}
          />
        </div>
      )}
    </div>
  );
}
