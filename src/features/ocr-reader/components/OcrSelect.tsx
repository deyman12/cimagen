import type { ReactNode } from "react";
import CreatorSelect, {
  type CreatorSelectOption,
} from "../../../shared/ui/CreatorSelect.tsx";

export default function OcrSelect<T extends string>(props: {
  label?: ReactNode;
  value: T;
  options: Array<CreatorSelectOption<T>>;
  disabled?: boolean;
  onChange: (value: T) => void;
}) {
  return <CreatorSelect {...props} />;
}
