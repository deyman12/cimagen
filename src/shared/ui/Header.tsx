import { Link, useLocation } from "react-router-dom";
import { useTheme } from "../../app/providers/ThemeContext.tsx";
import { Moon, Settings, Sun } from "lucide-react";

function BrandMark() {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M8 4.75H6.75a2 2 0 0 0-2 2V8M16 4.75h1.25a2 2 0 0 1 2 2V8M16 19.25h1.25a2 2 0 0 0 2-2V16M8 19.25H6.75a2 2 0 0 1-2-2V16"
        stroke="#ffffff"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
      <rect
        x="7.25"
        y="7.25"
        width="9.5"
        height="9.5"
        rx="2.6"
        stroke="#ffffff"
        strokeWidth="1.8"
      />
      <path
        d="M9.7 14.35 11.9 11.9a1 1 0 0 1 1.49-.01l2.65 2.92"
        stroke="#ffffff"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="10.9" cy="10.25" r="1.1" fill="#ffffff" />
      <path
        d="M18.2 5.6v2.4M17 6.8h2.4"
        stroke="#dbe4ff"
        strokeWidth="1.7"
        strokeLinecap="round"
      />
    </svg>
  );
}

export default function Header() {
  const { theme, toggleTheme } = useTheme();
  const location = useLocation();
  const isWidePage = location.pathname === "/watermark-tool";
  const isDark = theme === "dark";

  return (
    <header
      className="sticky top-0 z-50 backdrop-blur-md border-b"
      style={{
        backgroundColor: "var(--header-bg)",
        borderColor: "var(--border-color)",
      }}
    >
      <div
        className={`${isWidePage ? "max-w-[1840px]" : "max-w-7xl"} mx-auto px-3 sm:px-5 lg:px-6`}
      >
        <div className="flex items-center justify-between h-16">
          <Link to="/" className="flex items-center gap-3 no-underline group">
            <div
              className="w-10 h-10 rounded-xl flex items-center justify-center border transition-transform duration-200 group-hover:scale-[1.03]"
              style={{
                backgroundColor: "var(--color-primary-600)",
                borderColor: "rgba(255,255,255,0.18)",
                boxShadow: "0 6px 14px rgba(76, 110, 245, 0.22)",
              }}
            >
              <BrandMark />
            </div>
            <span
              className="text-[1.02rem] font-semibold tracking-[-0.03em]"
              style={{
                color: "var(--text-primary)",
                fontFamily: '"InkfreeBrand", "DMSansBrand", sans-serif',
              }}
            >
              cimagen
            </span>
          </Link>

          <div className="flex items-center gap-2">
            <Link
              to="/storage-model"
              aria-label="Model storage"
              title="Model storage"
              className="flex h-9 w-9 items-center justify-center rounded-full border transition-colors duration-200"
              style={{
                borderColor: "var(--border-color)",
                backgroundColor: "var(--bg-secondary)",
                color: "var(--text-secondary)",
              }}
            >
              <Settings size={17} />
            </Link>

            <button
              onClick={toggleTheme}
              className="relative w-14 h-7 rounded-full border transition-all duration-300 cursor-pointer focus:outline-none"
              style={{
                backgroundColor: isDark
                  ? "var(--color-primary-700)"
                  : "var(--bg-tertiary)",
                borderColor: isDark
                  ? "var(--color-primary-600)"
                  : "var(--border-color)",
              }}
              aria-label={`Switch to ${isDark ? "light" : "dark"} mode`}
            >
              <div
                className="absolute top-0.5 w-6 h-6 rounded-full transition-all duration-300 shadow-sm"
                style={{
                  left: isDark ? "calc(100% - 26px)" : "2px",
                  backgroundColor: isDark ? "#1e1b4b" : "#ffffff",
                }}
              >
                {/* Both icons are always mounted; the knob's slide carries the
                    state and this crossfade+rotate makes the swap read as one
                    intentional motion instead of a pop. `transition-*` is
                    neutralised under prefers-reduced-motion by the a11y floor. */}
                <span
                  className="absolute inset-0 flex items-center justify-center transition-all duration-300"
                  style={{
                    opacity: isDark ? 1 : 0,
                    transform: isDark ? "rotate(0deg)" : "rotate(-90deg)",
                  }}
                >
                  <Moon size={13} color="#a5b4fc" strokeWidth={2.5} />
                </span>
                <span
                  className="absolute inset-0 flex items-center justify-center transition-all duration-300"
                  style={{
                    opacity: isDark ? 0 : 1,
                    transform: isDark ? "rotate(90deg)" : "rotate(0deg)",
                  }}
                >
                  <Sun size={13} color="#f59e0b" strokeWidth={2.5} />
                </span>
              </div>
            </button>
          </div>
        </div>
      </div>
    </header>
  );
}
