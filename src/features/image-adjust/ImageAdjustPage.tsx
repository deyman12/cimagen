import SEO from "../../shared/ui/SEO.tsx";
import AdjustExportCard from "./components/AdjustExportCard.tsx";
import AdjustPreviewCard from "./components/AdjustPreviewCard.tsx";
import AdjustSettingsCard from "./components/AdjustSettingsCard.tsx";
import AdjustTopBar from "./components/AdjustTopBar.tsx";
import useImageAdjust from "./hooks/useImageAdjust.js";
import ToolPageLayout from "../../shared/ui/ToolPageLayout.tsx";

export default function ImageAdjustPage() {
  const { error, exportCard, previewCard, settingsCard } = useImageAdjust();

  return (
      <ToolPageLayout
        columns="xl:grid-cols-[minmax(0,1.35fr)_440px]"
        header={
          <>
            <SEO pageKey="image-adjust" />
            <AdjustTopBar />
          </>
        }
        error={error}
        left={<AdjustPreviewCard {...previewCard} />}
        right={
          <div className="space-y-4">
            <AdjustSettingsCard {...settingsCard} />
            <AdjustExportCard {...exportCard} />
          </div>
        }
      />
  );
}
