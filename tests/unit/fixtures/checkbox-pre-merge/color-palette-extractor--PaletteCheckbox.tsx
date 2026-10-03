import type { ComponentProps } from "react";
import CreatorCheckbox from "../../../shared/ui/CreatorCheckbox.tsx";

export default function PaletteCheckbox(
  props: ComponentProps<typeof CreatorCheckbox>,
) {
  return <CreatorCheckbox {...props} />;
}
