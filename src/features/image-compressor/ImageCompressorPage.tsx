import SEO from "../../shared/ui/SEO.tsx";
import CompressorExportCard from "./components/CompressorExportCard.tsx";
import CompressorPreviewCard from "./components/CompressorPreviewCard.tsx";
import CompressorSettingsCard from "./components/CompressorSettingsCard.tsx";
import CompressorTopBar from "./components/CompressorTopBar.tsx";
import useImageCompressor from "./hooks/useImageCompressor.js";
import ToolPageLayout from "../../shared/ui/ToolPageLayout.tsx";

export default function ImageCompressorPage() {
  const { error, exportCard, previewCard, settingsCard } =
    useImageCompressor();

  return (
      <ToolPageLayout
        columns="xl:grid-cols-[minmax(0,1.35fr)_440px]"
        header={
          <>
            <SEO pageKey="image-compressor" />
            <CompressorTopBar />
          </>
        }
        error={error}
        left={<CompressorPreviewCard {...previewCard} />}
        right={
          <div className="space-y-4">
            <CompressorSettingsCard {...settingsCard} />
            <CompressorExportCard {...exportCard} />
          </div>
        }
      />
  );
}
