import SEO from "../../shared/ui/SEO.tsx";
import ImageToLineArtLayout from "./components/ImageToLineArtLayout.tsx";
import LineArtErrorBanner from "./components/LineArtErrorBanner.tsx";
import LineArtExportCard from "./components/LineArtExportCard.tsx";
import LineArtPreviewCard from "./components/LineArtPreviewCard.tsx";
import LineArtSettingsCard from "./components/LineArtSettingsCard.tsx";
import LineArtTopBar from "./components/LineArtTopBar.tsx";
import useImageToLineArt from "./hooks/useImageToLineArt.js";

export default function ImageToLineArt() {
  const { error, exportCard, previewCard, settingsCard } = useImageToLineArt();

  return (
    <>
      <SEO pageKey="image-to-line-art" />

      <div
        className="w-full px-4 sm:px-6 lg:px-8 py-8 animate-fade-in"
        style={{ maxWidth: "1760px", margin: "0 auto" }}
      >
        <LineArtTopBar />
        <LineArtErrorBanner error={error} />

        <ImageToLineArtLayout
          left={
            <div className="space-y-4">
              <LineArtPreviewCard {...previewCard} />
              <LineArtExportCard {...exportCard} />
            </div>
          }
          right={<LineArtSettingsCard {...settingsCard} />}
        />
      </div>
    </>
  );
}
