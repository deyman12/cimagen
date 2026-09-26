import SEO from "../../shared/ui/SEO.tsx";
import MetadataExportCard from "./components/MetadataExportCard.tsx";
import MetadataLocationCard from "./components/MetadataLocationCard.tsx";
import MetadataPreviewCard from "./components/MetadataPreviewCard.tsx";
import MetadataResultCard from "./components/MetadataResultCard.tsx";
import MetadataSettingsCard from "./components/MetadataSettingsCard.tsx";
import MetadataViewerErrorBanner from "./components/MetadataViewerErrorBanner.tsx";
import MetadataViewerLayout from "./components/MetadataViewerLayout.tsx";
import MetadataViewerTopBar from "./components/MetadataViewerTopBar.tsx";
import useMetadataViewer from "./hooks/useMetadataViewer.js";

export default function MetadataViewer() {
  const {
    error,
    exportCard,
    locationCard,
    previewCard,
    resultCard,
    settingsCard,
  } = useMetadataViewer();

  return (
    <>
      <SEO pageKey="metadataViewer" />

      <div
        className="w-full px-4 sm:px-6 lg:px-8 py-8 animate-fade-in"
        style={{ maxWidth: "1760px", margin: "0 auto" }}
      >
        <MetadataViewerTopBar />
        <MetadataViewerErrorBanner error={error} />

        <MetadataViewerLayout
          left={
            <div className="space-y-4">
              <MetadataPreviewCard {...previewCard} />
              <MetadataResultCard {...resultCard} />
              <MetadataLocationCard {...locationCard} />
            </div>
          }
          right={
            <div className="space-y-4">
              <MetadataSettingsCard {...settingsCard} />
              <MetadataExportCard {...exportCard} />
            </div>
          }
        />
      </div>
    </>
  );
}
