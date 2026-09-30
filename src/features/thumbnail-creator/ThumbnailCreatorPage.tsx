import ErrorBanner from "../../shared/ui/ErrorBanner.tsx";
import SEO from "../../shared/ui/SEO.tsx";
import ThumbnailCreatorLayout from "./components/ThumbnailCreatorLayout.tsx";
import ThumbnailExportCard from "./components/ThumbnailExportCard.tsx";
import ThumbnailPreviewCard from "./components/ThumbnailPreviewCard.tsx";
import ThumbnailSettingsCard from "./components/ThumbnailSettingsCard.tsx";
import ThumbnailTopBar from "./components/ThumbnailTopBar.tsx";
import useThumbnailCreator from "./hooks/useThumbnailCreator.js";

export default function ThumbnailCreator() {
  const {
    error,
    exportCard,
    hiddenExportCanvasRef,
    historyPanel,
    previewCard,
    settingsCard,
  } = useThumbnailCreator();

  return (
    <>
      <SEO pageKey="thumbnailCreator" />
      <div
        className="w-full px-4 sm:px-6 lg:px-8 py-8 animate-fade-in"
        style={{ maxWidth: "1760px", margin: "0 auto" }}
      >
        <ThumbnailTopBar historyPanel={historyPanel} />

        <div className="mb-8">
          <h1
            className="text-2xl font-bold mb-1"
            style={{ color: "var(--text-primary)" }}
          >
            Thumbnail Generator
          </h1>
          <p className="text-sm" style={{ color: "var(--text-tertiary)" }}>
            Create thumbnail images with centered text and colored backgrounds.
          </p>
        </div>

        <ErrorBanner error={error} />

        <ThumbnailCreatorLayout
          left={<ThumbnailPreviewCard {...previewCard} />}
          right={
            <>
              <ThumbnailSettingsCard {...settingsCard} />
              <ThumbnailExportCard {...exportCard} />
            </>
          }
        />

        <canvas
          ref={hiddenExportCanvasRef}
          width={800}
          height={400}
          className="hidden"
        />
      </div>
    </>
  );
}
