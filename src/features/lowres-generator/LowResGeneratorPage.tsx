import LowResErrorBanner from "./components/LowResErrorBanner.tsx";
import LowResExportCard from "./components/LowResExportCard.tsx";
import LowResLayout from "./components/LowResLayout.tsx";
import LowResPreviewCard from "./components/LowResPreviewCard.tsx";
import LowResSettingsCard from "./components/LowResSettingsCard.tsx";
import LowResTopBar from "./components/LowResTopBar.tsx";
import useLowResGenerator from "./hooks/useLowResGenerator.js";

export default function LowResGenerator() {
  const { error, exportCard, previewCard, settingsCard } =
    useLowResGenerator();

  return (
    <div
      className="w-full px-4 sm:px-6 lg:px-8 py-8 animate-fade-in"
      style={{ maxWidth: "1760px", margin: "0 auto" }}
    >
      <LowResTopBar />
      <LowResErrorBanner error={error} />

      <LowResLayout
        left={<LowResPreviewCard {...previewCard} />}
        right={
          <div className="space-y-4">
            <LowResSettingsCard {...settingsCard} />
            <LowResExportCard {...exportCard} />
          </div>
        }
      />
    </div>
  );
}
