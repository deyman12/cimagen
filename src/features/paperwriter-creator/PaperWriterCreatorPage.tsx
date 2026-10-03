import SEO from "../../shared/ui/SEO.tsx";
import PaperWriterExportCard from "./components/PaperWriterExportCard.tsx";
import PaperWriterPreviewCard from "./components/PaperWriterPreviewCard.tsx";
import PaperWriterSettingsCard from "./components/PaperWriterSettingsCard.tsx";
import PaperWriterTopBar from "./components/PaperWriterTopBar.tsx";
import usePaperWriterCreator from "./hooks/usePaperWriterCreator.js";
import ToolPageLayout from "../../shared/ui/ToolPageLayout.tsx";

export default function PaperWriterCreator() {
  const { exportCard, historyPanel, pageState, previewCard, settingsCard } =
    usePaperWriterCreator();

  return (
    <>
      <SEO pageKey="paperWriterCreator" />
      <ToolPageLayout
        columns="xl:grid-cols-[minmax(0,1.2fr)_420px]"
        stackRight
        header={
          <>
            <PaperWriterTopBar historyPanel={historyPanel} />
            <div className="mb-8">
              <h1
                className="text-2xl font-bold mb-1"
                style={{ color: "var(--text-primary)" }}
              >
                Paper Writer Generator
              </h1>
              <p className="text-sm" style={{ color: "var(--text-tertiary)" }}>
                Convert text to handwritten-style paper pages.
              </p>
            </div>
          </>
        }
        error={pageState.error}
        left={<PaperWriterPreviewCard {...previewCard} />}
        right={
          <>
            <PaperWriterSettingsCard {...settingsCard} />
            <PaperWriterExportCard {...exportCard} />
          </>
        }
      />
    </>
  );
}
