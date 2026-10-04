import SEO from "../../shared/ui/SEO.tsx";
import ErrorBanner from "../../shared/ui/ErrorBanner.tsx";
import MemeLayersPanel from "./components/MemeLayersPanel.tsx";
import MemePageHeader from "./components/MemePageHeader.tsx";
import MemePreviewSection from "./components/MemePreviewSection.tsx";
import MemeTemplateGallery from "./components/MemeTemplateGallery.tsx";
import MemeToolbar from "./components/MemeToolbar.tsx";
import useMemeEditor from "./hooks/useMemeEditor.js";
import RelatedToolsCard from "../../shared/ui/RelatedToolsCard.tsx";

export default function MemeGenerator() {
  const { error, hasTemplate, preview, templateGallery, toolbar, layersPanel } =
    useMemeEditor();

  const gridClass = hasTemplate
    ? "grid grid-cols-1 xl:grid-cols-[minmax(0,1.55fr)_340px_360px] gap-6 items-start"
    : "grid grid-cols-1 xl:grid-cols-[minmax(0,1.55fr)_340px] gap-6 items-start";

  return (
    <>
      <SEO pageKey="meme-generator" />

      <div
        className="w-full px-3 sm:px-5 lg:px-6 py-6 animate-fade-in"
        style={{ maxWidth: "1840px", margin: "0 auto" }}
      >
        <MemePageHeader />
        <ErrorBanner error={error} />

        <div className={gridClass}>
          <div className="space-y-4 xl:min-w-0">
            <MemePreviewSection {...preview} />
            {hasTemplate && <MemeToolbar {...toolbar} />}
          </div>

          <div className="xl:self-start space-y-4">
            <MemeTemplateGallery {...templateGallery} />
            <RelatedToolsCard sourceId="meme-generator" />
          </div>

          {hasTemplate && (
            <div className="xl:self-start">
              <MemeLayersPanel {...layersPanel} />
            </div>
          )}
        </div>
      </div>
    </>
  );
}
