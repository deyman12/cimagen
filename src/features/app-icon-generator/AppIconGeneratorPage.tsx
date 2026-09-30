import ErrorBanner from "../../shared/ui/ErrorBanner.tsx";
import SEO from "../../shared/ui/SEO.tsx";
import AppIconExportCard from "./components/AppIconExportCard.tsx";
import AppIconLayout from "./components/AppIconLayout.tsx";
import AppIconPreviewCard from "./components/AppIconPreviewCard.tsx";
import AppIconSettingsCard from "./components/AppIconSettingsCard.tsx";
import AppIconTopBar from "./components/AppIconTopBar.tsx";
import useAppIconGenerator from "./hooks/useAppIconGenerator.js";

export default function AppIconGenerator() {
  const { exportCard, pageState, previewCard, settingsCard } =
    useAppIconGenerator();
  return (
    <>
      <SEO pageKey="appIconGenerator" />
      <div
        className="w-full px-4 sm:px-6 lg:px-8 py-8 animate-fade-in"
        style={{ maxWidth: "1760px", margin: "0 auto" }}
      >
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
        <ErrorBanner error={pageState.error} />
        <AppIconLayout
          left={<AppIconPreviewCard {...previewCard} />}
          right={
            <>
              <AppIconSettingsCard {...settingsCard} />
              <AppIconExportCard {...exportCard} />
            </>
          }
        />
      </div>
    </>
  );
}
