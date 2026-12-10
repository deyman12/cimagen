import SEO from "../../shared/ui/SEO.tsx";
import BeforeAfterExportCard from "./components/BeforeAfterExportCard.tsx";
import BeforeAfterPreviewCard from "./components/BeforeAfterPreviewCard.tsx";
import BeforeAfterSettingsCard from "./components/BeforeAfterSettingsCard.tsx";
import BeforeAfterTopBar from "./components/BeforeAfterTopBar.tsx";
import useBeforeAfterCombiner from "./hooks/useBeforeAfterCombiner.js";
import ToolPageLayout from "../../shared/ui/ToolPageLayout.tsx";

export default function BeforeAfterCombiner() {
  const { exportCard, hiddenExportCanvasRef, pageState, previewCard, settingsCard } =
    useBeforeAfterCombiner();

  return (
    <>
      <SEO pageKey="beforeAfterCombiner" />
      <ToolPageLayout
        columns="xl:grid-cols-[minmax(0,1.2fr)_420px]"
        stackRight
        header={
          <>
            <BeforeAfterTopBar />
            <div className="mb-8">
              <h1
                className="text-2xl font-bold mb-1"
                style={{ color: "var(--text-primary)" }}
              >
                Before/After Combiner
              </h1>
              <p className="text-sm" style={{ color: "var(--text-tertiary)" }}>
                Combine two images into one comparison: side by side, stacked,
                or a split view with the divider baked in — with editable
                labels drawn on the export.
              </p>
            </div>
          </>
        }
        error={pageState.error}
        left={<BeforeAfterPreviewCard {...previewCard} />}
        right={
          <>
            <BeforeAfterSettingsCard {...settingsCard} />
            <BeforeAfterExportCard {...exportCard} />
          </>
        }
      >
        <canvas ref={hiddenExportCanvasRef} className="hidden" />
      </ToolPageLayout>
    </>
  );
}
