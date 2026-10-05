import ColorField from "../../../shared/ui/ColorField.tsx";
import HtmlSelect from "./HtmlSelect.tsx";
import type {
  HtmlSelectOption,
  HtmlTheme,
} from "../lib/htmlConstants.js";

export type HtmlThemeControlsProps = {
  backgroundColor: string;
  fullPage: boolean;
  onBackgroundColorChange: (value: string) => void;
  onThemeChange: (theme: HtmlTheme) => void;
  theme: HtmlTheme;
  themeOptions: Array<HtmlSelectOption<HtmlTheme>>;
};

export default function HtmlThemeControls({
  backgroundColor,
  fullPage,
  onBackgroundColorChange,
  onThemeChange,
  theme,
  themeOptions,
}: HtmlThemeControlsProps) {
  return (
    <div className="space-y-4">
      <HtmlSelect
        label="Theme"
        value={theme}
        options={themeOptions}
        onChange={onThemeChange}
      />

      <ColorField
        label="Background canvas"
        value={backgroundColor}
        disabled={fullPage}
        onChange={onBackgroundColorChange}
        hint="Full Page capture ignores this canvas background and renders the page as-is."
      />
    </div>
  );
}
