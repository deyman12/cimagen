import SEO from "../../shared/ui/SEO.tsx";
import SplitterExportCard from "./components/SplitterExportCard.tsx";
import SplitterPreviewCard from "./components/SplitterPreviewCard.tsx";
import SplitterSettingsCard from "./components/SplitterSettingsCard.tsx";
import SplitterTopBar from "./components/SplitterTopBar.tsx";
import useImageSplitter from "./hooks/useImageSplitter.js";
import ToolPageLayout from "../../shared/ui/ToolPageLayout.tsx";

export default function ImageSplitter() {
  const { exportCard, pageState, previewCard, settingsCard } =
    useImageSplitter();

  return (
    <>
      <SEO pageKey="imageSplitter" />
      <ToolPageLayout
        columns="xl:grid-cols-[minmax(0,1.2fr)_420px]"
        stackRight
        header={
          <>
            <SplitterTopBar />
            <div className="mb-8">
              <h1
                className="text-2xl font-bold mb-1"
                style={{ color: "var(--text-primary)" }}
              >
                Image Splitter
              </h1>
              <p className="text-sm" style={{ color: "var(--text-tertiary)" }}>
                Split one image into tiles for carousels and profile grids —
                a seamless 1 × 3 panorama, a story strip, or a 3 × 3 grid.
              </p>
            </div>
          </>
        }
        error={pageState.error}
        left={<SplitterPreviewCard {...previewCard} />}
        right={
          <>
            <SplitterSettingsCard {...settingsCard} />
            <SplitterExportCard {...exportCard} />
          </>
        }
      />
    </>
  );
}
