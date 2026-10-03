import SEO from "../../shared/ui/SEO.tsx";
import BackgroundRemoverSettings from "./components/BackgroundRemoverSettings.tsx";
import BackgroundRemoverTopBar from "./components/BackgroundRemoverTopBar.tsx";
import BeforeAfterPreview from "./components/BeforeAfterPreview.tsx";
import useBackgroundRemover from "./hooks/useBackgroundRemover.js";
import ToolPageLayout from "../../shared/ui/ToolPageLayout.tsx";

export default function BackgroundRemover() {
  const { error, comparisonPreview, settingsPanel } = useBackgroundRemover();

  return (
    <>
      <SEO pageKey="background-remover" />

      <ToolPageLayout
        columns="xl:grid-cols-[minmax(0,1.35fr)_380px]"
        maxWidth="1680px"
        header={<BackgroundRemoverTopBar />}
        error={error}
        left={<BeforeAfterPreview {...comparisonPreview} />}
        right={<BackgroundRemoverSettings {...settingsPanel} />}
      />
    </>
  );
}
