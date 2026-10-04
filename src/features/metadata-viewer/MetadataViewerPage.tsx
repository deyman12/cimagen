import SEO from "../../shared/ui/SEO.tsx";
import MetadataExportCard from "./components/MetadataExportCard.tsx";
import MetadataLocationCard from "./components/MetadataLocationCard.tsx";
import MetadataPreviewCard from "./components/MetadataPreviewCard.tsx";
import MetadataResultCard from "./components/MetadataResultCard.tsx";
import MetadataSettingsCard from "./components/MetadataSettingsCard.tsx";
import MetadataViewerTopBar from "./components/MetadataViewerTopBar.tsx";
import useMetadataViewer from "./hooks/useMetadataViewer.js";
import ToolPageLayout from "../../shared/ui/ToolPageLayout.tsx";
import RelatedToolsCard from "../../shared/ui/RelatedToolsCard.tsx";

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

      <ToolPageLayout
        columns="xl:grid-cols-[minmax(0,1.4fr)_420px]"
        header={<MetadataViewerTopBar />}
        error={error}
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
            <RelatedToolsCard sourceId="metadata" />
          </div>
        }
      />
    </>
  );
}
