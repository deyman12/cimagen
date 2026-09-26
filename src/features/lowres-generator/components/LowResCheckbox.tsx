import type { ComponentProps } from "react";
import CreatorCheckbox from "../../../shared/ui/CreatorCheckbox.tsx";

type LowResCheckboxProps = ComponentProps<typeof CreatorCheckbox>;

export default function LowResCheckbox(props: LowResCheckboxProps) {
  return <CreatorCheckbox {...props} />;
}
