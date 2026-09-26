import SEO from "../../shared/ui/SEO.tsx";
import AsciiErrorBanner from "./components/AsciiErrorBanner.tsx";
import AsciiExportCard from "./components/AsciiExportCard.tsx";
import AsciiPreviewCard from "./components/AsciiPreviewCard.tsx";
import AsciiSettingsCard from "./components/AsciiSettingsCard.tsx";
import AsciiTopBar from "./components/AsciiTopBar.tsx";
import ImageToAsciiLayout from "./components/ImageToAsciiLayout.tsx";
import useImageToAscii from "./hooks/useImageToAscii.js";

export default function ImageToAsciiConverter() {
  const { error, exportCard, previewCard, settingsCard } = useImageToAscii();

  return (
    <>
      <SEO pageKey="imageToAscii" />

      <div
        className="w-full px-4 sm:px-6 lg:px-8 py-8 animate-fade-in"
        style={{ maxWidth: "1760px", margin: "0 auto" }}
      >
        <AsciiTopBar />
        <AsciiErrorBanner error={error} />

        <ImageToAsciiLayout
          left={
            <div className="space-y-4">
              <AsciiPreviewCard {...previewCard} />
              <AsciiExportCard {...exportCard} />
            </div>
          }
          right={<AsciiSettingsCard {...settingsCard} />}
        />
      </div>
    </>
  );
}
