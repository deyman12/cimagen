import type { ReactNode } from "react";
import CreatorSelect, {
  type CreatorSelectOption,
} from "../../../shared/ui/CreatorSelect.tsx";

// Generic passthrough preserves CreatorSelect's `T` inference so callers can
// pass literal-union values (e.g. AsciiCharsetPreset) without a widening cast.
export default function AsciiSelect<T extends string>(props: {
  label?: ReactNode;
  value: T;
  options: Array<CreatorSelectOption<T>>;
  disabled?: boolean;
  onChange: (value: T) => void;
}) {
  // Explicit type argument keeps CreatorSelect's `T` pinned to AsciiSelect's so
  // a caller passing a literal-union value never sees it widen to `string`.
  return <CreatorSelect<T> {...props} />;
}
