import SEO from "../../shared/ui/SEO.tsx";
import PhotoFiltersExportCard from "./components/PhotoFiltersExportCard.tsx";
import PhotoFiltersPreviewCard from "./components/PhotoFiltersPreviewCard.tsx";
import PhotoFiltersSettingsCard from "./components/PhotoFiltersSettingsCard.tsx";
import PhotoFiltersTopBar from "./components/PhotoFiltersTopBar.tsx";
import usePhotoFilters from "./hooks/usePhotoFilters.js";
import ToolPageLayout from "../../shared/ui/ToolPageLayout.tsx";

export default function PhotoFilters() {
  const { exportCard, hiddenExportCanvasRef, pageState, previewCard, settingsCard } =
    usePhotoFilters();

  return (
    <>
      <SEO pageKey="photoFilters" />
      <ToolPageLayout
        columns="xl:grid-cols-[minmax(0,1.2fr)_420px]"
        stackRight
        header={
          <>
            <PhotoFiltersTopBar />
            <div className="mb-8">
              <h1
                className="text-2xl font-bold mb-1"
                style={{ color: "var(--text-primary)" }}
              >
                Photo Filters
              </h1>
              <p className="text-sm" style={{ color: "var(--text-tertiary)" }}>
                Curated preset looks — sepia, noir, vintage, fade, warm
                and cool — applied in one tap, with an intensity slider
                to blend the look back toward the original.
              </p>
            </div>
          </>
        }
        error={pageState.error}
        left={<PhotoFiltersPreviewCard {...previewCard} />}
        right={
          <>
            <PhotoFiltersSettingsCard {...settingsCard} />
            <PhotoFiltersExportCard {...exportCard} />
          </>
        }
      >
        <canvas ref={hiddenExportCanvasRef} className="hidden" />
      </ToolPageLayout>
    </>
  );
}
