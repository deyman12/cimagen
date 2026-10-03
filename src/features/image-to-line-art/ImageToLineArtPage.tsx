import SEO from "../../shared/ui/SEO.tsx";
import LineArtExportCard from "./components/LineArtExportCard.tsx";
import LineArtPreviewCard from "./components/LineArtPreviewCard.tsx";
import LineArtSettingsCard from "./components/LineArtSettingsCard.tsx";
import LineArtTopBar from "./components/LineArtTopBar.tsx";
import useImageToLineArt from "./hooks/useImageToLineArt.js";
import ToolPageLayout from "../../shared/ui/ToolPageLayout.tsx";

export default function ImageToLineArt() {
  const { error, exportCard, previewCard, settingsCard } = useImageToLineArt();

  return (
    <>
      <SEO pageKey="image-to-line-art" />

      <ToolPageLayout
        columns="xl:grid-cols-[minmax(0,1.35fr)_440px]"
        header={<LineArtTopBar />}
        error={error}
        left={
          <div className="space-y-4">
            <LineArtPreviewCard {...previewCard} />
            <LineArtExportCard {...exportCard} />
          </div>
        }
        right={<LineArtSettingsCard {...settingsCard} />}
      />
    </>
  );
}
