import SEO from "../../shared/ui/SEO.tsx";
import HistogramChartCard from "./components/HistogramChartCard.tsx";
import HistogramExportCard from "./components/HistogramExportCard.tsx";
import HistogramPreviewCard from "./components/HistogramPreviewCard.tsx";
import HistogramSettingsCard from "./components/HistogramSettingsCard.tsx";
import HistogramTopBar from "./components/HistogramTopBar.tsx";
import useImageHistogram from "./hooks/useImageHistogram.js";
import ToolPageLayout from "../../shared/ui/ToolPageLayout.tsx";

export default function ImageHistogram() {
  const { chartCard, exportCard, pageState, previewCard, settingsCard } =
    useImageHistogram();

  return (
    <>
      <SEO pageKey="imageHistogram" />
      <ToolPageLayout
        columns="xl:grid-cols-[minmax(0,1.2fr)_420px]"
        stackRight
        header={
          <>
            <HistogramTopBar />
            <div className="mb-8">
              <h1
                className="text-2xl font-bold mb-1"
                style={{ color: "var(--text-primary)" }}
              >
                Image Histogram
              </h1>
              <p className="text-sm" style={{ color: "var(--text-tertiary)" }}>
                Read an image's tonal distribution: RGB and luminance
                histograms with per-channel means, spread, and shadow and
                highlight clipping.
              </p>
            </div>
          </>
        }
        error={pageState.error}
        left={
          <div className="space-y-4">
            <HistogramPreviewCard {...previewCard} />
            <HistogramChartCard {...chartCard} />
          </div>
        }
        right={
          <>
            <HistogramSettingsCard {...settingsCard} />
            <HistogramExportCard {...exportCard} />
          </>
        }
      />
    </>
  );
}
