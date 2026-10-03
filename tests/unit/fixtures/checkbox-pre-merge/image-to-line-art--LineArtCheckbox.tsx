import type { ComponentProps } from "react";
import CreatorCheckbox from "../../../shared/ui/CreatorCheckbox.tsx";

export default function LineArtCheckbox(
  props: ComponentProps<typeof CreatorCheckbox>,
) {
  return <CreatorCheckbox {...props} />;
}
