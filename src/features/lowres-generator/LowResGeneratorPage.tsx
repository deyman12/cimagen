import SEO from "../../shared/ui/SEO.tsx";
import LowResExportCard from "./components/LowResExportCard.tsx";
import LowResPreviewCard from "./components/LowResPreviewCard.tsx";
import LowResSettingsCard from "./components/LowResSettingsCard.tsx";
import LowResTopBar from "./components/LowResTopBar.tsx";
import useLowResGenerator from "./hooks/useLowResGenerator.js";
import ToolPageLayout from "../../shared/ui/ToolPageLayout.tsx";

export default function LowResGenerator() {
  const { error, exportCard, previewCard, settingsCard } =
    useLowResGenerator();

  return (
      <ToolPageLayout
        columns="xl:grid-cols-[minmax(0,1.35fr)_440px]"
        header={
          <>
            <SEO pageKey="lowResGenerator" />
            <LowResTopBar />
          </>
        }
        error={error}
        left={<LowResPreviewCard {...previewCard} />}
        right={
          <div className="space-y-4">
            <LowResSettingsCard {...settingsCard} />
            <LowResExportCard {...exportCard} />
          </div>
        }
      />
  );
}
