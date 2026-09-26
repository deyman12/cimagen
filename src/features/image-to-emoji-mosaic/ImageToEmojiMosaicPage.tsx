import SEO from "../../shared/ui/SEO.tsx";
import EmojiExportCard from "./components/EmojiExportCard.tsx";
import EmojiMosaicErrorBanner from "./components/EmojiMosaicErrorBanner.tsx";
import EmojiMosaicPreviewCard from "./components/EmojiMosaicPreviewCard.tsx";
import EmojiMosaicSettingsCard from "./components/EmojiMosaicSettingsCard.tsx";
import EmojiMosaicTopBar from "./components/EmojiMosaicTopBar.tsx";
import ImageToEmojiMosaicLayout from "./components/ImageToEmojiMosaicLayout.tsx";
import useImageToEmojiMosaic from "./hooks/useImageToEmojiMosaic.js";

export default function ImageToEmojiMosaic() {
  const { error, exportCard, previewCard, settingsCard } =
    useImageToEmojiMosaic();

  return (
    <>
      <SEO pageKey="image-to-emoji-mosaic" />

      <div
        className="w-full px-4 sm:px-6 lg:px-8 py-8 animate-fade-in"
        style={{ maxWidth: "1760px", margin: "0 auto" }}
      >
        <EmojiMosaicTopBar />
        <EmojiMosaicErrorBanner error={error} />

        <ImageToEmojiMosaicLayout
          left={
            <div className="space-y-4">
              <EmojiMosaicPreviewCard {...previewCard} />
              <EmojiExportCard {...exportCard} />
            </div>
          }
          right={<EmojiMosaicSettingsCard {...settingsCard} />}
        />
      </div>
    </>
  );
}
