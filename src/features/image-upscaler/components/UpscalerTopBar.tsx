import { ArrowLeft } from "lucide-react";
import type { MouseEvent } from "react";
import { Link } from "react-router-dom";

export default function UpscalerTopBar() {
  return (
    <>
      <div className="flex items-center justify-between mb-8">
        <Link
          to="/"
          className="flex min-h-6 items-center gap-2 text-sm font-medium no-underline transition-colors"
          style={{ color: "var(--text-secondary)" }}
          onMouseEnter={(event: MouseEvent<HTMLAnchorElement>) => {
            event.currentTarget.style.color = "var(--color-primary-500)";
          }}
          onMouseLeave={(event: MouseEvent<HTMLAnchorElement>) => {
            event.currentTarget.style.color = "var(--text-secondary)";
          }}
        >
          <ArrowLeft size={16} />
          Back
        </Link>
      </div>

      <div className="mb-8">
        <h1
          className="text-2xl font-bold mb-1"
          style={{ color: "var(--text-primary)" }}
        >
          Image Upscaler
        </h1>
        <p className="text-sm" style={{ color: "var(--text-tertiary)" }}>
          Compare the original and upscaled image with a slider, switch between
          lazy-loaded upscale methods, and export higher-resolution results
          offline.
        </p>
      </div>
    </>
  );
}
