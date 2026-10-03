import SEO from "../../shared/ui/SEO.tsx";
import ThumbnailExportCard from "./components/ThumbnailExportCard.tsx";
import ThumbnailPreviewCard from "./components/ThumbnailPreviewCard.tsx";
import ThumbnailSettingsCard from "./components/ThumbnailSettingsCard.tsx";
import ThumbnailTopBar from "./components/ThumbnailTopBar.tsx";
import useThumbnailCreator from "./hooks/useThumbnailCreator.js";
import ToolPageLayout from "../../shared/ui/ToolPageLayout.tsx";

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
      <ToolPageLayout
        columns="xl:grid-cols-[minmax(0,1.2fr)_420px]"
        stackRight
        header={
          <>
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
          </>
        }
        error={error}
        left={<ThumbnailPreviewCard {...previewCard} />}
        right={
          <>
            <ThumbnailSettingsCard {...settingsCard} />
            <ThumbnailExportCard {...exportCard} />
          </>
        }
      >
        <canvas
          ref={hiddenExportCanvasRef}
          width={800}
          height={400}
          className="hidden"
        />
      </ToolPageLayout>
    </>
  );
}
