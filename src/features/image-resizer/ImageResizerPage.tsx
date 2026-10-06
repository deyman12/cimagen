import SEO from "../../shared/ui/SEO.tsx";
import ResizerExportCard from "./components/ResizerExportCard.tsx";
import ResizerQueueCard from "./components/ResizerQueueCard.tsx";
import ResizerSettingsCard from "./components/ResizerSettingsCard.tsx";
import ResizerTopBar from "./components/ResizerTopBar.tsx";
import useImageResizer from "./hooks/useImageResizer.js";
import ToolPageLayout from "../../shared/ui/ToolPageLayout.tsx";

export default function ImageResizerPage() {
  const { error, exportCard, queueCard, settingsCard } = useImageResizer();

  return (
      <ToolPageLayout
        columns="xl:grid-cols-[minmax(0,1.35fr)_440px]"
        header={
          <>
            <SEO pageKey="image-resizer" />
            <ResizerTopBar />
          </>
        }
        error={error}
        left={<ResizerQueueCard {...queueCard} />}
        right={
          <div className="space-y-4">
            <ResizerSettingsCard {...settingsCard} />
            <ResizerExportCard {...exportCard} />
          </div>
        }
      />
  );
}
