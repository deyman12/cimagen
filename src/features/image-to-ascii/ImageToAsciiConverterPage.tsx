import SEO from "../../shared/ui/SEO.tsx";
import AsciiExportCard from "./components/AsciiExportCard.tsx";
import AsciiPreviewCard from "./components/AsciiPreviewCard.tsx";
import AsciiSettingsCard from "./components/AsciiSettingsCard.tsx";
import AsciiTopBar from "./components/AsciiTopBar.tsx";
import useImageToAscii from "./hooks/useImageToAscii.js";
import ToolPageLayout from "../../shared/ui/ToolPageLayout.tsx";
import RelatedToolsCard from "../../shared/ui/RelatedToolsCard.tsx";

export default function ImageToAsciiConverter() {
  const { error, exportCard, previewCard, settingsCard } = useImageToAscii();

  return (
    <>
      <SEO pageKey="imageToAscii" />

      <ToolPageLayout
        columns="xl:grid-cols-[minmax(0,1.35fr)_440px]"
        stackRight
        header={<AsciiTopBar />}
        error={error}
        left={
          <div className="space-y-4">
            <AsciiPreviewCard {...previewCard} />
            <AsciiExportCard {...exportCard} />
          </div>
        }
        right={
          <>
            <AsciiSettingsCard {...settingsCard} />
            <RelatedToolsCard sourceId="image-to-ascii" />
          </>
        }
      />
    </>
  );
}
