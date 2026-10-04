import SEO from "../../shared/ui/SEO.tsx";
import AnsiExportCard from "./components/AnsiExportCard.tsx";
import AnsiPreviewCard from "./components/AnsiPreviewCard.tsx";
import AnsiSettingsCard from "./components/AnsiSettingsCard.tsx";
import AnsiTopBar from "./components/AnsiTopBar.tsx";
import useImageToAnsiArt from "./hooks/useImageToAnsiArt.js";
import ToolPageLayout from "../../shared/ui/ToolPageLayout.tsx";
import RelatedToolsCard from "../../shared/ui/RelatedToolsCard.tsx";

export default function ImageToAnsiArt() {
  const { error, exportCard, previewCard, settingsCard } = useImageToAnsiArt();

  return (
    <>
      <SEO pageKey="image-to-ansi-art" />

      <ToolPageLayout
        columns="xl:grid-cols-[minmax(0,1.35fr)_440px]"
        header={<AnsiTopBar />}
        error={error}
        left={
          <div className="space-y-4">
            <AnsiPreviewCard {...previewCard} />
            <AnsiExportCard {...exportCard} />
          </div>
        }
        right={
          <div className="space-y-4">
            <AnsiSettingsCard {...settingsCard} />
            <RelatedToolsCard sourceId="image-to-ansi-art" />
          </div>
        }
      />
    </>
  );
}
