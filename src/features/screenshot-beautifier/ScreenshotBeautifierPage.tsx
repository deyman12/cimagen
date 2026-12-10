import SEO from "../../shared/ui/SEO.tsx";
import ScreenshotBeautifierExportCard from "./components/ScreenshotBeautifierExportCard.tsx";
import ScreenshotBeautifierPreviewCard from "./components/ScreenshotBeautifierPreviewCard.tsx";
import ScreenshotBeautifierSettingsCard from "./components/ScreenshotBeautifierSettingsCard.tsx";
import ScreenshotBeautifierTopBar from "./components/ScreenshotBeautifierTopBar.tsx";
import useScreenshotBeautifier from "./hooks/useScreenshotBeautifier.js";
import ToolPageLayout from "../../shared/ui/ToolPageLayout.tsx";

export default function ScreenshotBeautifier() {
  const { exportCard, hiddenExportCanvasRef, pageState, previewCard, settingsCard } =
    useScreenshotBeautifier();

  return (
    <>
      <SEO pageKey="screenshotBeautifier" />
      <ToolPageLayout
        columns="xl:grid-cols-[minmax(0,1.2fr)_420px]"
        stackRight
        header={
          <>
            <ScreenshotBeautifierTopBar />
            <div className="mb-8">
              <h1
                className="text-2xl font-bold mb-1"
                style={{ color: "var(--text-primary)" }}
              >
                Screenshot Beautifier
              </h1>
              <p className="text-sm" style={{ color: "var(--text-tertiary)" }}>
                Place a screenshot on a solid or gradient backdrop with
                padding, rounded corners and a soft shadow — then export it at
                1x or 2x.
              </p>
            </div>
          </>
        }
        error={pageState.error}
        left={<ScreenshotBeautifierPreviewCard {...previewCard} />}
        right={
          <>
            <ScreenshotBeautifierSettingsCard {...settingsCard} />
            <ScreenshotBeautifierExportCard {...exportCard} />
          </>
        }
      >
        <canvas ref={hiddenExportCanvasRef} className="hidden" />
      </ToolPageLayout>
    </>
  );
}
