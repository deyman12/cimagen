import SEO from "../../shared/ui/SEO.tsx";
import GifExportCard from "./components/GifExportCard.tsx";
import GifPreviewCard from "./components/GifPreviewCard.tsx";
import GifSettingsCard from "./components/GifSettingsCard.tsx";
import GifTopBar from "./components/GifTopBar.tsx";
import useGifMaker from "./hooks/useGifMaker.js";
import ToolPageLayout from "../../shared/ui/ToolPageLayout.tsx";

export default function GifMaker() {
  const { exportCard, pageState, previewCard, settingsCard } = useGifMaker();

  return (
    <>
      <SEO pageKey="gifMaker" />
      <ToolPageLayout
        columns="xl:grid-cols-[minmax(0,1.2fr)_420px]"
        stackRight
        header={
          <>
            <GifTopBar />
            <div className="mb-8">
              <h1
                className="text-2xl font-bold mb-1"
                style={{ color: "var(--text-primary)" }}
              >
                GIF Maker
              </h1>
              <p className="text-sm" style={{ color: "var(--text-tertiary)" }}>
                Turn a queue of images into one animated GIF — set the
                frame delay and output size, choose whether it loops, and
                download the animation.
              </p>
            </div>
          </>
        }
        error={pageState.error}
        left={<GifPreviewCard {...previewCard} />}
        right={
          <>
            <GifSettingsCard {...settingsCard} />
            <GifExportCard {...exportCard} />
          </>
        }
      />
    </>
  );
}
