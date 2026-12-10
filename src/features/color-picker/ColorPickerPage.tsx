import SEO from "../../shared/ui/SEO.tsx";
import ColorPickerExportCard from "./components/ColorPickerExportCard.tsx";
import ColorPickerPreviewCard from "./components/ColorPickerPreviewCard.tsx";
import ColorPickerResultCard from "./components/ColorPickerResultCard.tsx";
import ColorPickerSettingsCard from "./components/ColorPickerSettingsCard.tsx";
import ColorPickerTopBar from "./components/ColorPickerTopBar.tsx";
import useColorPicker from "./hooks/useColorPicker.js";
import ToolPageLayout from "../../shared/ui/ToolPageLayout.tsx";

export default function ColorPicker() {
  const { exportCard, pageState, previewCard, resultCard, settingsCard } =
    useColorPicker();

  return (
    <>
      <SEO pageKey="colorPicker" />
      <ToolPageLayout
        columns="xl:grid-cols-[minmax(0,1.2fr)_420px]"
        stackRight
        header={
          <>
            <ColorPickerTopBar />
            <div className="mb-8">
              <h1
                className="text-2xl font-bold mb-1"
                style={{ color: "var(--text-primary)" }}
              >
                Color Picker
              </h1>
              <p className="text-sm" style={{ color: "var(--text-tertiary)" }}>
                Click any point of an image to read its exact colour: HEX,
                RGB and HSL values with copy buttons, a zoom loupe for
                precision, and a history of every colour you picked.
              </p>
            </div>
          </>
        }
        error={pageState.error}
        left={
          <div className="space-y-4">
            <ColorPickerPreviewCard {...previewCard} />
            <ColorPickerResultCard {...resultCard} />
          </div>
        }
        right={
          <>
            <ColorPickerSettingsCard {...settingsCard} />
            <ColorPickerExportCard {...exportCard} />
          </>
        }
      />
    </>
  );
}
