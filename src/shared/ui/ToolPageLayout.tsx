import ErrorBanner from "./ErrorBanner.tsx";
import type { ReactNode } from "react";

/**
 * The two-column page shell, written once after 26 features had each written it
 * themselves (`reports/68`).
 *
 * `columns`, `gap` and `padding` are unions of literal class strings rather than
 * free strings or numbers, because Tailwind only emits a utility it can see in
 * source at build time: a page that composed `xl:grid-cols-[…]` from a `{fr}` and a
 * `{px}` prop would ship a class that does not exist, and the page would collapse
 * to one column with nothing failing to say so. The members are the values the
 * census measured.
 */
export type ToolPageShellColumns =
  | "xl:grid-cols-[minmax(0,1.2fr)_420px]"
  | "xl:grid-cols-[minmax(0,1.2fr)_440px]"
  | "xl:grid-cols-[minmax(0,1.25fr)_420px]"
  | "xl:grid-cols-[minmax(0,1.3fr)_420px]"
  | "xl:grid-cols-[minmax(0,1.3fr)_440px]"
  | "xl:grid-cols-[minmax(0,1.35fr)_380px]"
  | "xl:grid-cols-[minmax(0,1.35fr)_420px]"
  | "xl:grid-cols-[minmax(0,1.35fr)_440px]"
  | "xl:grid-cols-[minmax(0,1.4fr)_420px]"
  | "xl:grid-cols-[minmax(0,1.45fr)_420px]"
  | "xl:grid-cols-[minmax(0,1.45fr)_460px]";

export type ToolPageLayoutProps = {
  /** The main column — measured `min-w-0` in all 26 shells, so it is not a prop. */
  left: ReactNode;
  /** The sidebar column. */
  right: ReactNode;
  columns: ToolPageShellColumns;
  /** The census measured gap-8 in 25 shells and gap-10 in one; nothing used 6. */
  gap?: "gap-8" | "gap-10";
  /** Sidebar stacks its cards with `space-y-4`: 15 shells say yes, 11 no. */
  stackRight?: boolean;
  maxWidth?: string;
  padding?: "px-4 sm:px-6 lg:px-8 py-8" | "px-4 sm:px-6 lg:px-8 py-6";
  /** Whatever the page rendered before the status banner: back row, title block. */
  header?: ReactNode;
  error?: string | null;
  /** Page content that belongs inside the shell after the grid, such as the
   *  hidden export canvas eight tools keep there. */
  children?: ReactNode;
};

export default function ToolPageLayout({
  left,
  right,
  columns,
  gap = "gap-8",
  stackRight = false,
  maxWidth = "1760px",
  padding = "px-4 sm:px-6 lg:px-8 py-8",
  header = null,
  error = null,
  children = null,
}: ToolPageLayoutProps) {
  return (
    <div
      className={`w-full ${padding} animate-fade-in`}
      style={{ maxWidth, margin: "0 auto" }}
    >
      {header}
      <ErrorBanner error={error} />

      <div className={`grid grid-cols-1 ${columns} ${gap} items-start`}>
        <div className="min-w-0">{left}</div>
        <div className={`xl:self-start${stackRight ? " space-y-4" : ""}`}>
          {right}
        </div>
      </div>

      {children}
    </div>
  );
}
