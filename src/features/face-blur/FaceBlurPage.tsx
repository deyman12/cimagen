import SEO from "../../shared/ui/SEO.tsx";
import FaceBlurPreviewCard from "./components/FaceBlurPreviewCard.tsx";
import FaceBlurResultDetailsCard from "./components/FaceBlurResultDetailsCard.tsx";
import FaceBlurSettingsCard from "./components/FaceBlurSettingsCard.tsx";
import FaceBlurTopBar from "./components/FaceBlurTopBar.tsx";
import useFaceBlur from "./hooks/useFaceBlur.js";
import ToolPageLayout from "../../shared/ui/ToolPageLayout.tsx";

export default function FaceBlurTool() {
  const { error, previewCard, settingsCard, resultDetailsCard } = useFaceBlur();

  return (
    <>
      <SEO pageKey="face-blur" />

      <ToolPageLayout
        columns="xl:grid-cols-[minmax(0,1.45fr)_460px]"
        gap="gap-10"
        header={<FaceBlurTopBar />}
        error={error}
        left={<FaceBlurPreviewCard {...previewCard} />}
        right={
          <div className="space-y-4">
            <FaceBlurSettingsCard {...settingsCard} />
            <FaceBlurResultDetailsCard {...resultDetailsCard} />
          </div>
        }
      />
    </>
  );
}
