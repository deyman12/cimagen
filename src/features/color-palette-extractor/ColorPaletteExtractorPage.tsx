import SEO from "../../shared/ui/SEO.tsx";
import ColorPaletteExtractorLayout from "./components/ColorPaletteExtractorLayout.tsx";
import PaletteErrorBanner from "./components/PaletteErrorBanner.tsx";
import PaletteExportCard from "./components/PaletteExportCard.tsx";
import PalettePreviewCard from "./components/PalettePreviewCard.tsx";
import PaletteSettingsCard from "./components/PaletteSettingsCard.tsx";
import PaletteTopBar from "./components/PaletteTopBar.tsx";
import useColorPaletteExtractor from "./hooks/useColorPaletteExtractor.js";

export default function ColorPaletteExtractor() {
  const { error, exportCard, previewCard, settingsCard } =
    useColorPaletteExtractor();

  return (
    <>
      <SEO pageKey="colorPaletteExtractor" />

      <div
        className="w-full px-4 sm:px-6 lg:px-8 py-8 animate-fade-in"
        style={{ maxWidth: "1760px", margin: "0 auto" }}
      >
        <PaletteTopBar />
        <PaletteErrorBanner error={error} />

        <ColorPaletteExtractorLayout
          left={<PalettePreviewCard {...previewCard} />}
          right={
            <>
              <PaletteSettingsCard {...settingsCard} />
              <PaletteExportCard {...exportCard} />
            </>
          }
        />
      </div>
    </>
  );
}
