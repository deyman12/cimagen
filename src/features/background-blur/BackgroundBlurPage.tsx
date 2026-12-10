import SEO from "../../shared/ui/SEO.tsx";
import BackgroundBlurExportCard from "./components/BackgroundBlurExportCard.tsx";
import BackgroundBlurPreviewCard from "./components/BackgroundBlurPreviewCard.tsx";
import BackgroundBlurSettingsCard from "./components/BackgroundBlurSettingsCard.tsx";
import BackgroundBlurTopBar from "./components/BackgroundBlurTopBar.tsx";
import useBackgroundBlur from "./hooks/useBackgroundBlur.js";
import ToolPageLayout from "../../shared/ui/ToolPageLayout.tsx";

export default function BackgroundBlur() {
  const { exportCard, pageState, previewCard, settingsCard } =
    useBackgroundBlur();

  return (
    <>
      <SEO pageKey="backgroundBlur" />
      <ToolPageLayout
        columns="xl:grid-cols-[minmax(0,1.2fr)_420px]"
        stackRight
        header={
          <>
            <BackgroundBlurTopBar />
            <div className="mb-8">
              <h1
                className="text-2xl font-bold mb-1"
                style={{ color: "var(--text-primary)" }}
              >
                Background Blur
              </h1>
              <p className="text-sm" style={{ color: "var(--text-tertiary)" }}>
                Give a photo the portrait look: the subject stays sharp
                while the background melts into a blur, with an optional
                dim to push the subject further forward.
              </p>
            </div>
          </>
        }
        error={pageState.error}
        left={<BackgroundBlurPreviewCard {...previewCard} />}
        right={
          <>
            <BackgroundBlurSettingsCard {...settingsCard} />
            <BackgroundBlurExportCard {...exportCard} />
          </>
        }
      />
    </>
  );
}
