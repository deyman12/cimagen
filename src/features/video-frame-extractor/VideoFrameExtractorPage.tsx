import SEO from "../../shared/ui/SEO.tsx";
import VideoExportCard from "./components/VideoExportCard.tsx";
import VideoPreviewCard from "./components/VideoPreviewCard.tsx";
import VideoSettingsCard from "./components/VideoSettingsCard.tsx";
import VideoTopBar from "./components/VideoTopBar.tsx";
import useVideoFrameExtractor from "./hooks/useVideoFrameExtractor.js";
import ToolPageLayout from "../../shared/ui/ToolPageLayout.tsx";

export default function VideoFrameExtractor() {
  const { exportCard, pageState, previewCard, settingsCard } =
    useVideoFrameExtractor();

  return (
    <>
      <SEO pageKey="videoFrameExtractor" />
      <ToolPageLayout
        columns="xl:grid-cols-[minmax(0,1.2fr)_420px]"
        stackRight
        header={
          <>
            <VideoTopBar />
            <div className="mb-8">
              <h1
                className="text-2xl font-bold mb-1"
                style={{ color: "var(--text-primary)" }}
              >
                Video Frame Extractor
              </h1>
              <p className="text-sm" style={{ color: "var(--text-tertiary)" }}>
                Capture still frames from a video at the timestamps you
                choose — download them one by one, or all together as a
                ZIP.
              </p>
            </div>
          </>
        }
        error={pageState.error}
        left={<VideoPreviewCard {...previewCard} />}
        right={
          <>
            <VideoSettingsCard {...settingsCard} />
            <VideoExportCard {...exportCard} />
          </>
        }
      />
    </>
  );
}
