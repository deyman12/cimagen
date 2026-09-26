import type { ComponentProps } from "react";
import CreatorCheckbox from "../../../shared/ui/CreatorCheckbox.tsx";

type AsciiCheckboxProps = ComponentProps<typeof CreatorCheckbox>;

export default function AsciiCheckbox(props: AsciiCheckboxProps) {
  return <CreatorCheckbox {...props} />;
}
