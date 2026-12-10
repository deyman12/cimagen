import SEO from "../../shared/ui/SEO.tsx";
import ImageDiffExportCard from "./components/ImageDiffExportCard.tsx";
import ImageDiffPreviewCard from "./components/ImageDiffPreviewCard.tsx";
import ImageDiffSettingsCard from "./components/ImageDiffSettingsCard.tsx";
import ImageDiffTopBar from "./components/ImageDiffTopBar.tsx";
import useImageDiffChecker from "./hooks/useImageDiffChecker.js";
import ToolPageLayout from "../../shared/ui/ToolPageLayout.tsx";

export default function ImageDiffChecker() {
  const { exportCard, pageState, previewCard, settingsCard } =
    useImageDiffChecker();

  return (
    <>
      <SEO pageKey="imageDiffChecker" />
      <ToolPageLayout
        columns="xl:grid-cols-[minmax(0,1.2fr)_420px]"
        stackRight
        header={
          <>
            <ImageDiffTopBar />
            <div className="mb-8">
              <h1
                className="text-2xl font-bold mb-1"
                style={{ color: "var(--text-primary)" }}
              >
                Image Diff Checker
              </h1>
              <p className="text-sm" style={{ color: "var(--text-tertiary)" }}>
                Compare two images pixel by pixel: changed pixels are
                highlighted over the dimmed original, with the changed
                share, mean difference and changed region measured.
              </p>
            </div>
          </>
        }
        error={pageState.error}
        left={<ImageDiffPreviewCard {...previewCard} />}
        right={
          <>
            <ImageDiffSettingsCard {...settingsCard} />
            <ImageDiffExportCard {...exportCard} />
          </>
        }
      />
    </>
  );
}
