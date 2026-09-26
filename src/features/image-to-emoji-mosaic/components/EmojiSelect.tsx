import type { ReactNode } from "react";
import CreatorSelect, {
  type CreatorSelectOption,
} from "../../../shared/ui/CreatorSelect.tsx";

// Generic passthrough preserves CreatorSelect's `T` inference so callers can
// pass literal-union values without a widening cast.
export default function EmojiSelect<T extends string>(props: {
  label?: ReactNode;
  value: T;
  options: Array<CreatorSelectOption<T>>;
  disabled?: boolean;
  onChange: (value: T) => void;
}) {
  return <CreatorSelect<T> {...props} />;
}
