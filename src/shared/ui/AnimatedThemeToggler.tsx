import { useTheme } from "../../app/providers/ThemeContext.tsx";
import { Moon, Sun } from "lucide-react";

/**
 * Compact animated theme control (owner Area 1: "replace the theme toggle with a
 * Magic UI animated-theme-toggler — it uses less space than a toggle switch and
 * animates").
 *
 * The Magic UI original drives `next-themes`; this app already owns its theme in
 * `ThemeContext`, so pulling `next-themes` in would add a second, competing
 * source of theme truth and a new dependency for a visual-only request. The
 * component is therefore adapted onto the existing state: same icon-only morph —
 * sun rotates/scales out as moon rotates/scales in, with a spring overshoot so the
 * swap reads as one intentional motion — but the click calls `toggleTheme` and the
 * direction reads `theme`, exactly like the pill switch it replaces.
 *
 * It is deliberately smaller than the w-14 track it supersedes (a w-9 icon button)
 * and keeps the 24 px touch affordance. The motion lives in inline `transition`
 * styles, which the global `* { transition-duration }` floor under
 * `prefers-reduced-motion` clamps to ~0, so reduced-motion users get an instant swap.
 */
export default function AnimatedThemeToggler({
  className = "",
}: {
  className?: string;
}) {
  const { theme, toggleTheme } = useTheme();
  const isDark = theme === "dark";

  const shared: React.CSSProperties = {
    position: "absolute",
    color: "var(--text-secondary)",
    transition:
      "opacity 300ms ease, transform 450ms cubic-bezier(0.34, 1.56, 0.64, 1)",
  };

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={`Switch to ${isDark ? "light" : "dark"} mode`}
      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg cursor-pointer focus:outline-none transition-colors duration-200 hover:bg-[var(--bg-tertiary)] ${className}`}
      style={{ color: "var(--text-secondary)" }}
    >
      <span
        aria-hidden="true"
        className="relative flex h-[18px] w-[18px] items-center justify-center"
      >
        <Sun
          size={18}
          strokeWidth={2.2}
          style={{
            ...shared,
            opacity: isDark ? 0 : 1,
            transform: isDark
              ? "rotate(-90deg) scale(0.4)"
              : "rotate(0deg) scale(1)",
          }}
        />
        <Moon
          size={18}
          strokeWidth={2.2}
          style={{
            ...shared,
            opacity: isDark ? 1 : 0,
            transform: isDark
              ? "rotate(0deg) scale(1)"
              : "rotate(90deg) scale(0.4)",
          }}
        />
      </span>
    </button>
  );
}
