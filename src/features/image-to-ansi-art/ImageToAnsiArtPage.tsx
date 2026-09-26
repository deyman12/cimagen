import SEO from "../../shared/ui/SEO.tsx";
import AnsiErrorBanner from "./components/AnsiErrorBanner.tsx";
import AnsiExportCard from "./components/AnsiExportCard.tsx";
import AnsiPreviewCard from "./components/AnsiPreviewCard.tsx";
import AnsiSettingsCard from "./components/AnsiSettingsCard.tsx";
import AnsiTopBar from "./components/AnsiTopBar.tsx";
import ImageToAnsiArtLayout from "./components/ImageToAnsiArtLayout.tsx";
import useImageToAnsiArt from "./hooks/useImageToAnsiArt.js";

export default function ImageToAnsiArt() {
  const { error, exportCard, previewCard, settingsCard } = useImageToAnsiArt();

  return (
    <>
      <SEO pageKey="image-to-ansi-art" />

      <div
        className="w-full px-4 sm:px-6 lg:px-8 py-8 animate-fade-in"
        style={{ maxWidth: "1760px", margin: "0 auto" }}
      >
        <AnsiTopBar />
        <AnsiErrorBanner error={error} />

        <ImageToAnsiArtLayout
          left={
            <div className="space-y-4">
              <AnsiPreviewCard {...previewCard} />
              <AnsiExportCard {...exportCard} />
            </div>
          }
          right={<AnsiSettingsCard {...settingsCard} />}
        />
      </div>
    </>
  );
}
