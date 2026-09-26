import type { ComponentProps } from "react";
import CreatorCheckbox from "../../../shared/ui/CreatorCheckbox.tsx";

type AnsiCheckboxProps = ComponentProps<typeof CreatorCheckbox>;

export default function AnsiCheckbox(props: AnsiCheckboxProps) {
  return <CreatorCheckbox {...props} />;
}
