import SEO from "../../shared/ui/SEO.tsx";
import PixelExportCard from "./components/PixelExportCard.tsx";
import PixelPaletteCard from "./components/PixelPaletteCard.tsx";
import PixelPreviewCard from "./components/PixelPreviewCard.tsx";
import PixelSettingsCard from "./components/PixelSettingsCard.tsx";
import PixelTopBar from "./components/PixelTopBar.tsx";
import useImageToPixel from "./hooks/useImageToPixel.js";
import ToolPageLayout from "../../shared/ui/ToolPageLayout.tsx";

export default function ImageToPixelConverter() {
  const { error, exportCard, paletteCard, previewCard, settingsCard } =
    useImageToPixel();

  return (
    <>
      <SEO pageKey="imageToPixel" />

      <ToolPageLayout
        columns="xl:grid-cols-[minmax(0,1.3fr)_440px]"
        stackRight
        header={<PixelTopBar />}
        error={error}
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
    </>
  );
}
