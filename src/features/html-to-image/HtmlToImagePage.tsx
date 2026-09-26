import SEO from "../../shared/ui/SEO.tsx";
import HtmlErrorBanner from "./components/HtmlErrorBanner.tsx";
import HtmlExportCard from "./components/HtmlExportCard.tsx";
import HtmlPreviewCard from "./components/HtmlPreviewCard.tsx";
import HtmlSettingsCard from "./components/HtmlSettingsCard.tsx";
import HtmlToImageLayout from "./components/HtmlToImageLayout.tsx";
import HtmlTopBar from "./components/HtmlTopBar.tsx";
import useHtmlToImage from "./hooks/useHtmlToImage.js";

export default function HtmlToImage() {
  const { error, exportCard, previewCard, settingsCard } = useHtmlToImage();

  return (
    <>
      <SEO pageKey="html-to-image" />

      <div
        className="w-full px-4 sm:px-6 lg:px-8 py-6 animate-fade-in"
        style={{ maxWidth: "1520px", margin: "0 auto" }}
      >
        <HtmlTopBar />
        <HtmlErrorBanner error={error} />

        <HtmlToImageLayout
          left={
            <div className="space-y-4">
              <HtmlPreviewCard {...previewCard} />
              <HtmlExportCard {...exportCard} />
            </div>
          }
          right={<HtmlSettingsCard {...settingsCard} />}
        />
      </div>
    </>
  );
}
