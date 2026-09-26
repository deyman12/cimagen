import SEO from "../../shared/ui/SEO.tsx";
import BackgroundRemoverErrorBanner from "./components/BackgroundRemoverErrorBanner.tsx";
import BackgroundRemoverLayout from "./components/BackgroundRemoverLayout.tsx";
import BackgroundRemoverSettings from "./components/BackgroundRemoverSettings.tsx";
import BackgroundRemoverTopBar from "./components/BackgroundRemoverTopBar.tsx";
import BeforeAfterPreview from "./components/BeforeAfterPreview.tsx";
import useBackgroundRemover from "./hooks/useBackgroundRemover.js";

export default function BackgroundRemover() {
  const { error, comparisonPreview, settingsPanel } = useBackgroundRemover();

  return (
    <>
      <SEO pageKey="background-remover" />

      <div
        className="w-full px-4 sm:px-6 lg:px-8 py-8 animate-fade-in"
        style={{ maxWidth: "1680px", margin: "0 auto" }}
      >
        <BackgroundRemoverTopBar />
        <BackgroundRemoverErrorBanner error={error} />

        <BackgroundRemoverLayout
          left={<BeforeAfterPreview {...comparisonPreview} />}
          right={<BackgroundRemoverSettings {...settingsPanel} />}
        />
      </div>
    </>
  );
}
