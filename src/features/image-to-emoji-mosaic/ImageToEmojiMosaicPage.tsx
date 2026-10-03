import SEO from "../../shared/ui/SEO.tsx";
import EmojiExportCard from "./components/EmojiExportCard.tsx";
import EmojiMosaicPreviewCard from "./components/EmojiMosaicPreviewCard.tsx";
import EmojiMosaicSettingsCard from "./components/EmojiMosaicSettingsCard.tsx";
import EmojiMosaicTopBar from "./components/EmojiMosaicTopBar.tsx";
import useImageToEmojiMosaic from "./hooks/useImageToEmojiMosaic.js";
import ToolPageLayout from "../../shared/ui/ToolPageLayout.tsx";

export default function ImageToEmojiMosaic() {
  const { error, exportCard, previewCard, settingsCard } =
    useImageToEmojiMosaic();

  return (
    <>
      <SEO pageKey="image-to-emoji-mosaic" />

      <ToolPageLayout
        columns="xl:grid-cols-[minmax(0,1.35fr)_440px]"
        header={<EmojiMosaicTopBar />}
        error={error}
        left={
          <div className="space-y-4">
            <EmojiMosaicPreviewCard {...previewCard} />
            <EmojiExportCard {...exportCard} />
          </div>
        }
        right={<EmojiMosaicSettingsCard {...settingsCard} />}
      />
    </>
  );
}
