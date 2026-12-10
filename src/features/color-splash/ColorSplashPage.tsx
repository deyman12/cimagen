import SEO from "../../shared/ui/SEO.tsx";
import ColorSplashExportCard from "./components/ColorSplashExportCard.tsx";
import ColorSplashPreviewCard from "./components/ColorSplashPreviewCard.tsx";
import ColorSplashSettingsCard from "./components/ColorSplashSettingsCard.tsx";
import ColorSplashTopBar from "./components/ColorSplashTopBar.tsx";
import useColorSplash from "./hooks/useColorSplash.js";
import ToolPageLayout from "../../shared/ui/ToolPageLayout.tsx";

export default function ColorSplash() {
  const { exportCard, hiddenExportCanvasRef, pageState, previewCard, settingsCard } =
    useColorSplash();

  return (
    <>
      <SEO pageKey="colorSplash" />
      <ToolPageLayout
        columns="xl:grid-cols-[minmax(0,1.2fr)_420px]"
        stackRight
        header={
          <>
            <ColorSplashTopBar />
            <div className="mb-8">
              <h1
                className="text-2xl font-bold mb-1"
                style={{ color: "var(--text-primary)" }}
              >
                Color Splash
              </h1>
              <p className="text-sm" style={{ color: "var(--text-tertiary)" }}>
                Keep one colour and turn the rest of the photo greyscale.
                Pick the colour, click the image to sample it, and tune
                how wide a hue range survives.
              </p>
            </div>
          </>
        }
        error={pageState.error}
        left={<ColorSplashPreviewCard {...previewCard} />}
        right={
          <>
            <ColorSplashSettingsCard {...settingsCard} />
            <ColorSplashExportCard {...exportCard} />
          </>
        }
      >
        <canvas ref={hiddenExportCanvasRef} className="hidden" />
      </ToolPageLayout>
    </>
  );
}
