import type { ReactNode } from "react";
import CreatorCheckbox from "../../../shared/ui/CreatorCheckbox.tsx";

export default function EmojiCheckbox(props: {
  checked: boolean;
  className?: string;
  compact?: boolean;
  description?: ReactNode;
  disabled?: boolean;
  label: ReactNode;
  onChange: (checked: boolean) => void;
}) {
  return <CreatorCheckbox {...props} />;
}
