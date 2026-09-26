import type { ReactNode } from "react";
import CreatorSelect from "../../../shared/ui/CreatorSelect.tsx";
import type { HtmlSelectOption } from "../lib/htmlConstants.js";

export type HtmlSelectProps<T extends string> = {
  label?: ReactNode;
  value: T;
  options: Array<HtmlSelectOption<T>>;
  disabled?: boolean;
  onChange: (value: T) => void;
};

/** Thin generic passthrough to the shared CreatorSelect. */
export default function HtmlSelect<T extends string>(
  props: HtmlSelectProps<T>,
) {
  return <CreatorSelect<T> {...props} />;
}
