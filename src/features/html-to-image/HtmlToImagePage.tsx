import SEO from "../../shared/ui/SEO.tsx";
import HtmlExportCard from "./components/HtmlExportCard.tsx";
import HtmlPreviewCard from "./components/HtmlPreviewCard.tsx";
import HtmlSettingsCard from "./components/HtmlSettingsCard.tsx";
import HtmlTopBar from "./components/HtmlTopBar.tsx";
import useHtmlToImage from "./hooks/useHtmlToImage.js";
import ToolPageLayout from "../../shared/ui/ToolPageLayout.tsx";

export default function HtmlToImage() {
  const { error, exportCard, previewCard, settingsCard } = useHtmlToImage();

  return (
    <>
      <SEO pageKey="html-to-image" />

      <ToolPageLayout
        columns="xl:grid-cols-[minmax(0,1.35fr)_420px]"
        maxWidth="1520px"
        padding="px-4 sm:px-6 lg:px-8 py-6"
        header={<HtmlTopBar />}
        error={error}
        left={
          <div className="space-y-4">
            <HtmlPreviewCard {...previewCard} />
            <HtmlExportCard {...exportCard} />
          </div>
        }
        right={<HtmlSettingsCard {...settingsCard} />}
      />
    </>
  );
}
