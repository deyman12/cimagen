import SEO from "../../shared/ui/SEO.tsx";
import RedactExportCard from "./components/RedactExportCard.tsx";
import RedactPreviewCard from "./components/RedactPreviewCard.tsx";
import RedactSettingsCard from "./components/RedactSettingsCard.tsx";
import RedactTopBar from "./components/RedactTopBar.tsx";
import useRedactBrush from "./hooks/useRedactBrush.js";
import ToolPageLayout from "../../shared/ui/ToolPageLayout.tsx";

export default function RedactBrush() {
  const { exportCard, hiddenExportCanvasRef, pageState, previewCard, settingsCard } =
    useRedactBrush();

  return (
    <>
      <SEO pageKey="redactBrush" />
      <ToolPageLayout
        columns="xl:grid-cols-[minmax(0,1.2fr)_420px]"
        stackRight
        header={
          <>
            <RedactTopBar />
            <div className="mb-8">
              <h1
                className="text-2xl font-bold mb-1"
                style={{ color: "var(--text-primary)" }}
              >
                Redact Brush
              </h1>
              <p className="text-sm" style={{ color: "var(--text-tertiary)" }}>
                Hide names, faces, plates and secrets before you share a
                screenshot — drag a region, pick pixelate, blur or solid, and
                export. Nothing leaves your browser.
              </p>
            </div>
          </>
        }
        error={pageState.error}
        left={<RedactPreviewCard {...previewCard} />}
        right={
          <>
            <RedactSettingsCard {...settingsCard} />
            <RedactExportCard {...exportCard} />
          </>
        }
      >
        <canvas ref={hiddenExportCanvasRef} className="hidden" />
      </ToolPageLayout>
    </>
  );
}
