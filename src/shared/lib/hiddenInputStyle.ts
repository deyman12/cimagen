import type { CSSProperties } from "react";

/**
 * Single source for the visually-hidden file input style duplicated across
 * 22 feature slices (CQ-111). Pair with `tabIndex={-1}` and
 * `aria-hidden="true"` on the input so the chooser never enters the
 * accessibility tree or tab order (D2); the visible trigger button owns the
 * interaction via the ref or label.
 */
export const HIDDEN_INPUT_STYLE: CSSProperties = {
  position: "absolute",
  width: "1px",
  height: "1px",
  padding: 0,
  margin: "-1px",
  overflow: "hidden",
  clip: "rect(0, 0, 0, 0)",
  whiteSpace: "nowrap",
  border: 0,
};
