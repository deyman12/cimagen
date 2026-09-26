import SEO from "../../shared/ui/SEO.tsx";
import ImageToPixelLayout from "./components/ImageToPixelLayout.tsx";
import PixelErrorBanner from "./components/PixelErrorBanner.tsx";
import PixelExportCard from "./components/PixelExportCard.tsx";
import PixelPaletteCard from "./components/PixelPaletteCard.tsx";
import PixelPreviewCard from "./components/PixelPreviewCard.tsx";
import PixelSettingsCard from "./components/PixelSettingsCard.tsx";
import PixelTopBar from "./components/PixelTopBar.tsx";
import useImageToPixel from "./hooks/useImageToPixel.js";

export default function ImageToPixelConverter() {
  const { error, exportCard, paletteCard, previewCard, settingsCard } =
    useImageToPixel();

  return (
    <>
      <SEO pageKey="imageToPixel" />

      <div
        className="w-full px-4 sm:px-6 lg:px-8 py-8 animate-fade-in"
        style={{ maxWidth: "1760px", margin: "0 auto" }}
      >
        <PixelTopBar />
        <PixelErrorBanner error={error} />

        <ImageToPixelLayout
          left={
            <div className="space-y-4">
              <PixelPreviewCard {...previewCard} />
              {paletteCard.palette.length > 0 && (
                <PixelPaletteCard {...paletteCard} />
              )}
            </div>
          }
          right={
            <>
              <PixelSettingsCard {...settingsCard} />
              <PixelExportCard {...exportCard} />
            </>
          }
        />
      </div>
    </>
  );
}
