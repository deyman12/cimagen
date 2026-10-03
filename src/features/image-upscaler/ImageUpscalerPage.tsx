import SEO from "../../shared/ui/SEO.tsx";
import UpscalerPreviewCard from "./components/UpscalerPreviewCard.tsx";
import UpscalerResultDetailsCard from "./components/UpscalerResultDetailsCard.tsx";
import UpscalerSettingsCard from "./components/UpscalerSettingsCard.tsx";
import UpscalerTopBar from "./components/UpscalerTopBar.tsx";
import useImageUpscaler from "./hooks/useImageUpscaler.js";
import ToolPageLayout from "../../shared/ui/ToolPageLayout.tsx";

export default function ImageUpscaler() {
  const { error, previewCard, resultDetailsCard, settingsCard } =
    useImageUpscaler();

  return (
    <>
      <SEO pageKey="image-upscaler" />

      <ToolPageLayout
        columns="xl:grid-cols-[minmax(0,1.35fr)_440px]"
        header={<UpscalerTopBar />}
        error={error}
        left={
          <div className="space-y-4">
            <UpscalerPreviewCard {...previewCard} />
            <UpscalerResultDetailsCard {...resultDetailsCard} />
          </div>
        }
        right={<UpscalerSettingsCard {...settingsCard} />}
      />
    </>
  );
}
