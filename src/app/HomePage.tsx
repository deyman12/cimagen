import { useEffect, useMemo, useState, type MouseEvent } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  ArrowUp,
  BarChart3,
  CreditCard,
  EyeOff,
  FileImage,
  FileText,
  FileType,
  Heart,
  Image,
  Info,
  Layers,
  LayoutGrid,
  Palette,
  Pin,
  QrCode,
  ScanText,
  Scissors,
  Sliders,
  Smartphone,
  Sparkles,
  Skull,
  type LucideIcon,
} from "lucide-react";
import LazyImage from "../shared/ui/LazyImage.tsx";
import SEO from "../shared/ui/SEO.tsx";
import ToolSearch from "../shared/ui/ToolSearch.tsx";
import tools from "../content/tools.js";
import {
  TOOL_CATEGORY_ORDER,
  type ToolCategory,
  type ToolDefinition,
} from "../shared/types/toolTypes.js";
import {
  makeSeed,
  readShufflePreference,
  shuffleWithSeed,
  writeShufflePreference,
} from "./homeShuffle.js";
import {
  QUICK_ACCESS_LIMIT,
  readRecentTools,
  recordRecentTool,
  togglePinnedTool,
  type RecentToolState,
} from "./homeRecent.js";

const ICONS: Record<string, LucideIcon> = {
  image: Image,
  barChart3: BarChart3,
  palette: Palette,
  info: Info,
  skull: Skull,
  fileText: FileText,
  creditCard: CreditCard,
  sparkles: Sparkles,
  heart: Heart,
  fileImage: FileImage,
  fileType: FileType,
  layers: Layers,
  sliders: Sliders,
  scanText: ScanText,
  smartphone: Smartphone,
  scissors: Scissors,
  qrCode: QrCode,
  eyeOff: EyeOff,
  layoutGrid: LayoutGrid,
};

/** The pill row is the taxonomy plus one "everything" view. */
type CategoryFilter = "All" | ToolCategory;

const FILTERS: readonly CategoryFilter[] = ["All", ...TOOL_CATEGORY_ORDER] as const;

/** Grid state: an explicit opt-out, or an order the seed replays. */
type ShuffleState = { enabled: boolean; seed: number };

const BASE_PATH = import.meta.env.BASE_URL.replace(/\/$/, "");

/** `href` as the router renders it -> the catalogue's site-root-relative path. */
function toolPathFromHref(href: string | null): string | null {
  if (!href) return null;
  if (!href.startsWith("/")) return null;
  return href.startsWith(BASE_PATH) ? href.slice(BASE_PATH.length) || "/" : href;
}

/** Every tool link inside the page, so a click can be recorded as "used". */
function toolFromClick(target: EventTarget | null): ToolDefinition | null {
  if (!(target instanceof HTMLElement)) return null;
  const anchor = target.closest("a[href]");
  if (!(anchor instanceof HTMLAnchorElement)) return null;
  const path = toolPathFromHref(anchor.getAttribute("href"));
  if (!path) return null;
  return tools.find((tool) => tool.href === path) ?? null;
}

function ToolCard({ tool }: { tool: ToolDefinition }) {
  const Icon = ICONS[tool.icon] || Image;

  return (
    <Link
      to={tool.href}
      className="group block rounded-xl border overflow-hidden transition-all duration-200 no-underline"
      style={{
        backgroundColor: "var(--card-bg)",
        borderColor: "var(--border-color)",
        boxShadow: "var(--card-shadow)",
      }}
      onMouseEnter={(event) => {
        event.currentTarget.style.boxShadow =
          "0 0 0 1px rgba(76, 110, 245, 0.18), var(--card-shadow-hover)";
        event.currentTarget.style.borderColor = "var(--color-primary-500)";
      }}
      onMouseLeave={(event) => {
        event.currentTarget.style.boxShadow = "var(--card-shadow)";
        event.currentTarget.style.borderColor = "var(--border-color)";
      }}
    >
      <LazyImage
        src={tool.thumbnail}
        alt={tool.title}
        className="relative w-full overflow-hidden"
        style={{ aspectRatio: "16/9" }}
      />

      <div className="p-5">
        <div className="flex items-start gap-3 mb-3">
          <div
            className="w-11 h-11 rounded-lg border flex items-center justify-center flex-shrink-0"
            style={{
              backgroundColor: "rgba(76, 110, 245, 0.08)",
              borderColor: "rgba(76, 110, 245, 0.18)",
              color: "var(--color-primary-700)",
            }}
            aria-hidden="true"
          >
            <Icon size={20} />
          </div>

          <h3
            className="text-lg font-semibold m-0 leading-6"
            style={{ color: "var(--text-primary)" }}
          >
            {tool.title}
          </h3>
        </div>

        <p
          className="text-sm mb-4 leading-relaxed"
          style={{ color: "var(--text-secondary)" }}
        >
          {tool.description}
        </p>

        <div className="flex items-center justify-between gap-3">
          <span
            className="text-sm font-medium"
            style={{ color: "var(--color-primary-700)" }}
          >
            Open tool
          </span>
          <ArrowRight
            size={16}
            aria-hidden="true"
            className="transition-transform duration-200 group-hover:translate-x-0.5"
            style={{ color: "var(--color-primary-700)" }}
          />
        </div>
      </div>
    </Link>
  );
}

/**
 * The recently used / pinned strip. Pinned tools come first, then the recents
 * they do not already cover, so a pinned tool never appears twice and a chip is
 * always one click. The pin control is a sibling of the link rather than a
 * button inside it: a button inside an anchor is invalid HTML and a second
 * action inside the same target.
 */
function QuickAccess({
  state,
  toolsById,
  onTogglePin,
}: {
  state: RecentToolState;
  toolsById: Map<string, ToolDefinition>;
  onTogglePin: (id: string) => void;
}) {
  const pinned = state.pinned
    .map((id) => toolsById.get(id))
    .filter((tool): tool is ToolDefinition => Boolean(tool));
  const pinnedIds = new Set(pinned.map((tool) => tool.id));
  const recents = state.recent
    .map((id) => toolsById.get(id))
    .filter(
      (tool): tool is ToolDefinition =>
        tool !== undefined && !pinnedIds.has(tool.id),
    );
  const chips = [...pinned, ...recents].slice(0, QUICK_ACCESS_LIMIT);
  const isPinned = (id: string): boolean => state.pinned.includes(id);

  return (
    <div className="mt-4 max-w-2xl mx-auto">
      <div className="flex flex-wrap items-center justify-center gap-x-2 gap-y-2">
        <span
          className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide"
          style={{ color: "var(--text-tertiary)" }}
        >
          <Pin size={12} aria-hidden="true" />
          Recently Used / Pinned
        </span>

        {/*
          The chip row wraps, never scrolls sideways: a horizontal scroller
          paints a grey scrollbar under the chips, and on a phone that bar is
          the widest one on the page. Three chips fit, and they wrap rather
          than hiding a chip past the right edge.
        */}

        {chips.length === 0 ? (
          <span className="text-xs" style={{ color: "var(--text-tertiary)" }}>
            Tools you open or pin appear here.
          </span>
        ) : (
          <div
            className="flex flex-wrap items-center justify-center gap-2 max-w-full"
            role="list"
            aria-label="Recently used and pinned tools"
          >
            {chips.map((tool) => {
              const Icon = ICONS[tool.icon] || Image;
              const pinnedNow = isPinned(tool.id);
              return (
                <span
                  key={tool.id}
                  role="listitem"
                  className="inline-flex items-center flex-shrink-0 rounded-full border overflow-hidden"
                  style={{
                    borderColor: pinnedNow
                      ? "rgba(76, 110, 245, 0.34)"
                      : "var(--border-color)",
                    backgroundColor: pinnedNow
                      ? "rgba(76, 110, 245, 0.06)"
                      : "var(--card-bg)",
                  }}
                >
                  <Link
                    to={tool.href}
                    className="inline-flex min-h-8 items-center gap-1.5 pl-3 pr-1.5 text-xs font-medium no-underline"
                    style={{ color: "var(--text-primary)" }}
                  >
                    <Icon
                      size={13}
                      aria-hidden="true"
                      style={{ color: "var(--color-primary-700)" }}
                    />
                    {tool.title}
                  </Link>
                  <button
                    type="button"
                    onClick={() => onTogglePin(tool.id)}
                    aria-pressed={pinnedNow}
                    aria-label={`${pinnedNow ? "Unpin" : "Pin"} ${tool.title}`}
                    title={`${pinnedNow ? "Unpin" : "Pin"} ${tool.title}`}
                    className="inline-flex min-h-8 min-w-6 items-center justify-center px-1.5 mr-1 rounded-full cursor-pointer border-none bg-transparent"
                    style={{
                      color: pinnedNow
                        ? "var(--color-primary-700)"
                        : "var(--text-tertiary)",
                    }}
                  >
                    <Pin
                      size={12}
                      aria-hidden="true"
                      fill={pinnedNow ? "currentColor" : "none"}
                    />
                  </button>
                </span>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

export default function Home() {
  const [shuffle, setShuffle] = useState<ShuffleState>(() => {
    const stored = readShufflePreference();
    if (stored === "off") return { enabled: false, seed: 0 };
    // First visit (or unreadable storage): default ON with a fresh seed;
    // the effect below persists it, so later mounts replay the same order.
    return { enabled: true, seed: stored ?? makeSeed() };
  });
  const [showBackToTop, setShowBackToTop] = useState(false);
  const [filter, setFilter] = useState<CategoryFilter>("All");
  const [recent, setRecent] = useState<RecentToolState>(() =>
    readRecentTools(),
  );

  useEffect(() => {
    const handleScroll = () => {
      setShowBackToTop(window.scrollY > 360);
    };

    handleScroll();
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  useEffect(() => {
    writeShufflePreference(shuffle.enabled ? shuffle.seed : "off");
  }, [shuffle]);

  const displayedTools = useMemo(
    () => (shuffle.enabled ? shuffleWithSeed(tools, shuffle.seed) : tools),
    [shuffle],
  );

  const visibleTools = useMemo(
    () =>
      filter === "All"
        ? displayedTools
        : displayedTools.filter((tool) => tool.category === filter),
    [displayedTools, filter],
  );

  const toolsById = useMemo(
    () => new Map(tools.map((tool) => [tool.id, tool])),
    [],
  );

  const counts = useMemo(() => {
    const byCategory = new Map<ToolCategory, number>(
      TOOL_CATEGORY_ORDER.map((category) => [category, 0]),
    );
    for (const tool of tools) {
      byCategory.set(tool.category, (byCategory.get(tool.category) ?? 0) + 1);
    }
    return byCategory;
  }, []);

  const countFor = (option: CategoryFilter): number =>
    option === "All" ? tools.length : (counts.get(option) ?? 0);

  // Records "used" for every tool link on the page, including the quick-access
  // chips: one capture-phase handler, so a new surface cannot forget to.
  const handleToolClick = (event: MouseEvent<HTMLDivElement>) => {
    const tool = toolFromClick(event.target);
    if (!tool) return;
    setRecent(recordRecentTool(tool.id));
  };

  return (
    <div onClickCapture={handleToolClick}>
      <SEO pageKey="home" />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14 animate-fade-in">
        {/*
          D3: the hero answers "what is this" and hands over to the catalogue
          with the search box and the quick-access strip. It carries no second
          "explore" button: the catalogue is the next thing on the page, and the
          filters below are the way into it.
        */}
        <div className="text-center mb-10 sm:mb-12">
          <h1
            className="text-[3.4rem] sm:text-[4.6rem] lg:text-[5.35rem] leading-[0.92] tracking-[-0.055em] mb-4"
            style={{
              color: "var(--text-primary)",
              fontFamily: '"InkfreeBrand", "DatatypeHero", sans-serif',
            }}
          >
            CimaGen
          </h1>

          <p
            className="text-lg sm:text-xl leading-relaxed max-w-2xl mx-auto"
            style={{ color: "var(--text-secondary)" }}
          >
            {tools.length} client-side image tools for conversion, cleanup and
            creative processing — in the browser, private by default.
          </p>

          <ToolSearch tools={tools} />

          <QuickAccess
            state={recent}
            toolsById={toolsById}
            onTogglePin={(id) => setRecent(togglePinnedTool(id))}
          />
        </div>

        {/*
          A <section> only becomes a landmark for assistive tech once it has an
          accessible name, so the region is labelled by its own heading — without
          that the catalogue is a bare group and the hand-over target has no name.
        */}
        <section
          id="catalogue"
          aria-labelledby="catalogue-heading"
          className="scroll-mt-24"
        >
          <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
            <h2
              id="catalogue-heading"
              className="text-xl font-semibold m-0"
              style={{ color: "var(--text-primary)" }}
            >
              All tools{" "}
              <span
                className="text-sm font-normal"
                style={{ color: "var(--text-tertiary)" }}
              >
                ({tools.length})
              </span>
            </h2>

            <div className="flex items-center gap-3">
              {/*
                The state lives in the icon, not in a second switch: the arrow
                points right when the authored order is showing and turns green
                pointing left when the seeded shuffle is on.
              */}
              <button
                type="button"
                onClick={() =>
                  setShuffle((current) =>
                    current.enabled
                      ? { enabled: false, seed: current.seed }
                      : { enabled: true, seed: makeSeed() },
                  )
                }
                aria-pressed={shuffle.enabled}
                className="inline-flex items-center gap-2 min-h-10 rounded-xl border px-3 cursor-pointer"
                style={{
                  borderColor: shuffle.enabled
                    ? "rgba(22, 163, 74, 0.35)"
                    : "var(--border-color)",
                  backgroundColor: "var(--card-bg)",
                  color: "var(--text-primary)",
                }}
              >
                <ArrowRight
                  size={15}
                  aria-hidden="true"
                  className="flex-shrink-0 transition-transform duration-300"
                  style={{
                    transform: shuffle.enabled
                      ? "rotate(180deg)"
                      : "rotate(0deg)",
                    color: shuffle.enabled ? "#16a34a" : "var(--text-tertiary)",
                  }}
                />
                <span className="text-sm font-medium">Shuffle</span>
              </button>

              <a
                href="https://github.com/motebaya"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-2 h-10 rounded-xl border px-3 text-sm font-medium no-underline"
                style={{
                  borderColor: "var(--border-color)",
                  backgroundColor: "var(--card-bg)",
                  color: "var(--text-secondary)",
                }}
              >
                <Info size={15} aria-hidden="true" />
                About
              </a>
            </div>
          </div>

          {/*
            Sticky under the 64px header so the filter is reachable however far
            the grid is scrolled. It is a button group, not a tablist: the grid
            below is one list, and the pills filter it rather than selecting
            between five panels.
          */}
          <div
            className="sticky top-16 z-30 py-3 -mx-4 px-4 sm:mx-0 sm:px-0"
            style={{ backgroundColor: "var(--bg-primary)" }}
          >
            {/*
              Wrapped, not horizontally scrolled: the mobile floor
              (`tests/tools/mobile-foundation.spec.ts`) refuses a control that
              sits mostly off-screen, and a pill you have to swipe sideways to
              find is the same failure with an extra gesture. Two rows at 390px
              is the honest cost; the row is still sticky.
            */}
            <div
              role="group"
              aria-label="Filter tools by category"
              className="flex flex-wrap items-center gap-2"
            >
              {FILTERS.map((option) => {
                const active = filter === option;
                return (
                  <button
                    key={option}
                    type="button"
                    onClick={() => setFilter(option)}
                    aria-pressed={active}
                    className="inline-flex flex-shrink-0 items-center gap-1.5 min-h-9 rounded-full border px-3.5 text-sm font-medium cursor-pointer transition-colors duration-200"
                    style={{
                      borderColor: active
                        ? "var(--color-primary-600)"
                        : "var(--border-color)",
                      backgroundColor: active
                        ? "var(--color-primary-600)"
                        : "var(--card-bg)",
                      color: active ? "#ffffff" : "var(--text-secondary)",
                    }}
                  >
                    <span>{option}{" "}</span>
                    <span
                      className="text-xs tabular-nums"
                      style={{
                        color: active
                          ? "rgba(255, 255, 255, 0.75)"
                          : "var(--text-tertiary)",
                      }}
                    >
                      {countFor(option)}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <p role="status" aria-live="polite" className="sr-only">
            Showing {visibleTools.length} of {tools.length} tools
            {filter === "All" ? "" : ` in ${filter}`}.
          </p>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 mt-2">
            {visibleTools.map((tool) => (
              <ToolCard key={tool.id} tool={tool} />
            ))}
          </div>

          <p
            className="mt-8 text-center text-sm"
            style={{ color: "var(--text-tertiary)" }}
          >
            Found a bug or have an idea for a new tool?{" "}
            <a
              href="https://github.com/motebaya/cimagen/issues"
              target="_blank"
              rel="noreferrer"
              className="underline underline-offset-4"
              style={{ color: "var(--text-secondary)" }}
            >
              Share it on GitHub Issues
            </a>
          </p>
        </section>
      </div>

      <button
        type="button"
        onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
        inert={!showBackToTop}
        className={`fixed bottom-6 right-6 z-40 inline-flex items-center justify-center w-11 h-11 rounded-full border transition-all duration-200 ${showBackToTop ? "opacity-100 translate-y-0" : "opacity-0 translate-y-3 pointer-events-none"}`}
        style={{
          borderColor: "rgba(76, 110, 245, 0.42)",
          backgroundColor: "var(--color-primary-600)",
          boxShadow: "0 10px 24px rgba(76, 110, 245, 0.28)",
          color: "#ffffff",
        }}
        aria-label="Back to top"
      >
        <ArrowUp size={16} />
      </button>
    </div>
  );
}
