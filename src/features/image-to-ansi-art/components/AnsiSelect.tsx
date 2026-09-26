import type { ReactNode } from "react";
import CreatorSelect, {
  type CreatorSelectOption,
} from "../../../shared/ui/CreatorSelect.tsx";

// Generic passthrough preserves CreatorSelect's `T` inference so callers can
// pass literal-union values (e.g. AnsiRenderMode) without a widening cast.
export default function AnsiSelect<T extends string>(props: {
  label?: ReactNode;
  value: T;
  options: Array<CreatorSelectOption<T>>;
  disabled?: boolean;
  onChange: (value: T) => void;
}) {
  // Explicit type argument keeps CreatorSelect's `T` pinned to AnsiSelect's so
  // a caller passing a literal-union value never sees it widen to `string`.
  return <CreatorSelect<T> {...props} />;
}
