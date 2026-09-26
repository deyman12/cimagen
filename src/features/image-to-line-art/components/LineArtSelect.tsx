import type { ComponentProps, ReactNode } from "react";
import CreatorSelect from "../../../shared/ui/CreatorSelect.tsx";

/**
 * Thin wrapper over shared CreatorSelect. NOTE (behavior freeze): CreatorSelect's
 * `T extends string` constraint is a compile-time-only gate, but this slice also
 * renders a numeric-valued select (Output Scale). Runtime is unchanged, so props
 * are widened here and cast once at the shared call site.
 */
export default function LineArtSelect<T extends string | number>(props: {
  label?: ReactNode;
  value: T;
  options: Array<{ value: T; label: ReactNode; description?: ReactNode }>;
  disabled?: boolean;
  onChange: (value: T) => void;
}) {
  return (
    <CreatorSelect
      {...(props as unknown as ComponentProps<typeof CreatorSelect>)}
    />
  );
}
