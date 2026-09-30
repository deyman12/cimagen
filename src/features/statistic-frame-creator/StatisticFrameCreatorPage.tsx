import ErrorBanner from "../../shared/ui/ErrorBanner.tsx";
import SEO from "../../shared/ui/SEO.tsx";
import StatisticFrameExportCard from "./components/StatisticFrameExportCard.tsx";
import StatisticFrameLayout from "./components/StatisticFrameLayout.tsx";
import StatisticFramePreviewCard from "./components/StatisticFramePreviewCard.tsx";
import StatisticFrameSettingsCard from "./components/StatisticFrameSettingsCard.tsx";
import StatisticFrameTopBar from "./components/StatisticFrameTopBar.tsx";
import useStatisticFrameCreator from "./hooks/useStatisticFrameCreator.js";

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
      <div
        className="w-full px-4 sm:px-6 lg:px-8 py-8 animate-fade-in"
        style={{ maxWidth: "1760px", margin: "0 auto" }}
      >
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

        <ErrorBanner error={pageState.error} />

        <StatisticFrameLayout
          left={<StatisticFramePreviewCard {...previewCard} />}
          right={
            <>
              <StatisticFrameSettingsCard {...settingsCard} />
              <StatisticFrameExportCard {...exportCard} />
            </>
          }
        />

        <canvas ref={hiddenExportCanvasRef} className="hidden" />
      </div>
    </>
  );
}
