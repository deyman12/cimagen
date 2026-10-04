import SEO from "../../shared/ui/SEO.tsx";
import AppIconExportCard from "./components/AppIconExportCard.tsx";
import AppIconPreviewCard from "./components/AppIconPreviewCard.tsx";
import AppIconSettingsCard from "./components/AppIconSettingsCard.tsx";
import AppIconTopBar from "./components/AppIconTopBar.tsx";
import useAppIconGenerator from "./hooks/useAppIconGenerator.js";
import ToolPageLayout from "../../shared/ui/ToolPageLayout.tsx";
import RelatedToolsCard from "../../shared/ui/RelatedToolsCard.tsx";

export default function AppIconGenerator() {
  const { exportCard, pageState, previewCard, settingsCard } =
    useAppIconGenerator();
  return (
    <>
      <SEO pageKey="appIconGenerator" />
      <ToolPageLayout
        columns="xl:grid-cols-[minmax(0,1.25fr)_420px]"
        stackRight
        header={
          <>
            <AppIconTopBar />
            <div className="mb-8">
              <h1
                className="text-2xl font-bold mb-1"
                style={{ color: "var(--text-primary)" }}
              >
                App Icon Generator
              </h1>
              <p className="text-sm" style={{ color: "var(--text-tertiary)" }}>
                Generate Android and iOS app icons with proper directory structure.
              </p>
            </div>
          </>
        }
        error={pageState.error}
        left={<AppIconPreviewCard {...previewCard} />}
        right={
          <>
            <AppIconSettingsCard {...settingsCard} />
            <AppIconExportCard {...exportCard} />
            <RelatedToolsCard sourceId="app-icon-generator" />
          </>
        }
      />
    </>
  );
}
