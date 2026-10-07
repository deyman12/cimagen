import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  BarChart3,
  CreditCard,
  FileImage,
  FileText,
  FileType,
  Heart,
  Image,
  Info,
  Layers,
  Palette,
  ScanText,
  Shuffle,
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
  type ToolDefinition,
} from "../shared/types/toolTypes.js";
import {
  makeSeed,
  readShufflePreference,
  shuffleWithSeed,
  writeShufflePreference,
} from "./homeShuffle.js";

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
};

/** Grid state: an explicit opt-out, or an order the seed replays. */
type ShuffleState = { enabled: boolean; seed: number };

/**
 * IN-02 (HD-04): the approved taxonomy IS the information architecture, so the
 * catalogue renders as one section per category. Group order comes from
 * `TOOL_CATEGORY_ORDER`, never from the array order, and a category with no
 * tools renders no section — an empty heading is clutter. Within a category the
 * incoming order is preserved, which is what keeps both the authored order and
 * a seeded shuffle deterministic.
 */
function groupByCategory(ordered: ToolDefinition[]) {
  return TOOL_CATEGORY_ORDER.map((category) => ({
    category,
    items: ordered.filter((tool) => tool.category === category),
  })).filter((group) => group.items.length > 0);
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
          >
            <Icon size={20} />
          </div>

          <h4
            className="text-lg font-semibold m-0 leading-6"
            style={{ color: "var(--text-primary)" }}
          >
            {tool.title}
          </h4>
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
            className="transition-transform duration-200 group-hover:translate-x-0.5"
            style={{ color: "var(--color-primary-700)" }}
          />
        </div>
      </div>
    </Link>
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

  return (
    <>
      <SEO pageKey="home" />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14 animate-fade-in">
        {/*
          D3: the hero answers "what is this" and hands over. It carries no tool
          links on purpose — the catalogue below is the product, and a shortcut
          list here would be a second, drifting copy of it.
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

          <div className="mt-5">
            <a
              href="#catalogue"
              className="inline-flex items-center gap-2 h-11 rounded-xl px-5 text-sm font-medium text-white no-underline"
              style={{
                backgroundColor: "var(--color-primary-600)",
                boxShadow: "var(--card-shadow)",
              }}
            >
              Explore tools
              <ArrowDown size={15} aria-hidden="true" focusable="false" />
            </a>
          </div>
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
          <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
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
                className="inline-flex items-center gap-3 h-10 rounded-xl border px-3 text-left cursor-pointer"
                style={{
                  borderColor: shuffle.enabled
                    ? "rgba(76, 110, 245, 0.34)"
                    : "var(--border-color)",
                  backgroundColor: shuffle.enabled
                    ? "rgba(76, 110, 245, 0.06)"
                    : "var(--card-bg)",
                  color: "var(--text-primary)",
                }}
              >
                <span
                  className="inline-flex items-center justify-center w-6 h-6 rounded-md"
                  style={{
                    backgroundColor: shuffle.enabled
                      ? "rgba(76, 110, 245, 0.12)"
                      : "var(--bg-tertiary)",
                    color: shuffle.enabled
                      ? "var(--color-primary-700)"
                      : "var(--text-tertiary)",
                  }}
                >
                  <Shuffle size={14} />
                </span>

                <span className="text-sm font-medium">Shuffle</span>

                <span
                  className="relative inline-flex h-5 w-9 flex-shrink-0 rounded-full transition-colors"
                  style={{
                    backgroundColor: shuffle.enabled
                      ? "var(--color-primary-600)"
                      : "#cbd5e1",
                  }}
                >
                  <span
                    className="absolute top-[2px] left-[2px] h-4 w-4 rounded-full bg-white transition-transform duration-200"
                    style={{
                      transform: shuffle.enabled
                        ? "translateX(16px)"
                        : "translateX(0)",
                    }}
                  />
                </span>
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
                <Info size={15} />
                About
              </a>
            </div>
          </div>

          <div className="space-y-10">
            {groupByCategory(displayedTools).map((group) => (
              <section
                key={group.category}
                aria-labelledby={`catalogue-${group.category.toLowerCase()}`}
              >
                <h3
                  id={`catalogue-${group.category.toLowerCase()}`}
                  className="text-lg font-semibold m-0 mb-4"
                  style={{ color: "var(--text-primary)" }}
                >
                  {group.category}{" "}
                  <span
                    className="text-sm font-normal"
                    style={{ color: "var(--text-tertiary)" }}
                  >
                    ({group.items.length})
                  </span>
                </h3>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                  {group.items.map((tool) => (
                    <ToolCard key={tool.id} tool={tool} />
                  ))}
                </div>
              </section>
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
    </>
  );
}
