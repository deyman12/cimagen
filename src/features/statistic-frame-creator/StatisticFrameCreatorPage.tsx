import SEO from "../../shared/ui/SEO.tsx";
import StatisticFrameExportCard from "./components/StatisticFrameExportCard.tsx";
import StatisticFramePreviewCard from "./components/StatisticFramePreviewCard.tsx";
import StatisticFrameSettingsCard from "./components/StatisticFrameSettingsCard.tsx";
import StatisticFrameTopBar from "./components/StatisticFrameTopBar.tsx";
import useStatisticFrameCreator from "./hooks/useStatisticFrameCreator.js";
import ToolPageLayout from "../../shared/ui/ToolPageLayout.tsx";
import RelatedToolsCard from "../../shared/ui/RelatedToolsCard.tsx";

export default function StatisticFrameCreator() {
  const {
    exportCard,
    hiddenExportCanvasRef,
    historyPanel,
    pageState,
    previewCard,
    settingsCard,
  } = useStatisticFrameCreator();

  return (
    <>
      <SEO pageKey="statisticFrameCreator" />
      <ToolPageLayout
        columns="xl:grid-cols-[minmax(0,1.2fr)_420px]"
        stackRight
        header={
          <>
            <StatisticFrameTopBar historyPanel={historyPanel} />
            <div className="mb-8">
              <h1
                className="text-2xl font-bold mb-1"
                style={{ color: "var(--text-primary)" }}
              >
                Statistic Frame Generator
              </h1>
              <p className="text-sm" style={{ color: "var(--text-tertiary)" }}>
                Create statistic overlays on background images with customizable
                text.
              </p>
            </div>
          </>
        }
        error={pageState.error}
        left={<StatisticFramePreviewCard {...previewCard} />}
        right={
          <>
            <StatisticFrameSettingsCard {...settingsCard} />
            <StatisticFrameExportCard {...exportCard} />
            <RelatedToolsCard sourceId="statistic-frame" />
          </>
        }
      >
        <canvas ref={hiddenExportCanvasRef} className="hidden" />
      </ToolPageLayout>
    </>
  );
}
