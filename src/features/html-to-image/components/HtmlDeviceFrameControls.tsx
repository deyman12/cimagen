import Toggle from "../../../shared/ui/Toggle.tsx";

export type HtmlDeviceFrameControlsProps = {
  deviceFrame: boolean;
  fullPage: boolean;
  onDeviceFrameChange: (value: boolean) => void;
  onFullPageChange: (value: boolean) => void;
  onShadowChange: (value: boolean) => void;
  shadow: boolean;
};

export default function HtmlDeviceFrameControls({
  deviceFrame,
  fullPage,
  onDeviceFrameChange,
  onFullPageChange,
  onShadowChange,
  shadow,
}: HtmlDeviceFrameControlsProps) {
  return (
    <div className="space-y-3">
      <Toggle
        checked={fullPage}
        onChange={onFullPageChange}
        label="Full Page"
        description="Capture the page exactly as it renders, without added background or presentation chrome."
      />
      <Toggle
        checked={deviceFrame}
        onChange={onDeviceFrameChange}
        disabled={fullPage}
        label="Device Frame"
        description="Wrap the capture inside a browser-style presentation frame."
      />
      <Toggle
        checked={shadow}
        onChange={onShadowChange}
        disabled={fullPage}
        label="Shadow"
        description="Add presentation shadow only when using wrapped background mode."
      />
    </div>
  );
}
