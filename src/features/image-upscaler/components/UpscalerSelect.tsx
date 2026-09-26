import type { ComponentProps } from "react";
import CreatorSelect from "../../../shared/ui/CreatorSelect.tsx";

export default function UpscalerSelect(props: ComponentProps<typeof CreatorSelect>) {
  return <CreatorSelect {...props} />;
}
