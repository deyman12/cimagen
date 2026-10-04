import SEO from "../../shared/ui/SEO.tsx";
import PaletteExportCard from "./components/PaletteExportCard.tsx";
import PalettePreviewCard from "./components/PalettePreviewCard.tsx";
import PaletteSettingsCard from "./components/PaletteSettingsCard.tsx";
import PaletteTopBar from "./components/PaletteTopBar.tsx";
import useColorPaletteExtractor from "./hooks/useColorPaletteExtractor.js";
import ToolPageLayout from "../../shared/ui/ToolPageLayout.tsx";
import RelatedToolsCard from "../../shared/ui/RelatedToolsCard.tsx";

export default function ColorPaletteExtractor() {
  const { error, exportCard, previewCard, settingsCard } =
    useColorPaletteExtractor();

  return (
    <>
      <SEO pageKey="colorPaletteExtractor" />

      <ToolPageLayout
        columns="xl:grid-cols-[minmax(0,1.3fr)_420px]"
        stackRight
        header={<PaletteTopBar />}
        error={error}
        left={<PalettePreviewCard {...previewCard} />}
        right={
          <>
            <PaletteSettingsCard {...settingsCard} />
            <PaletteExportCard {...exportCard} />
            <RelatedToolsCard sourceId="color-palette-extractor" />
          </>
        }
      />
    </>
  );
}
