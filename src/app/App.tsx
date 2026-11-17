import { lazy, Suspense, useEffect, type ComponentType } from "react";
import { Routes, Route, Link, useLocation } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import Header from "../shared/ui/Header.tsx";
import Footer from "../shared/ui/Footer.tsx";
import StatusAnnouncer from "../shared/ui/StatusAnnouncer.tsx";
import ModelConsentDialog from "../shared/ui/ModelConsentDialog.tsx";
import { loadAllFonts } from "../shared/lib/fontLoader.js";
import { appRoutes } from "./routes.js";

// A route chunk whose fetch was refused is remembered as failed by the browser:
// re-importing the same specifier rejects again without touching the network, so
// the only recovery is a fresh document. Bounded by path — a second consecutive
// failure on the same route is a real outage and must not reload-loop.
const CHUNK_RELOAD_STAMP = "cimagen:chunk-reload";

function recoverFromChunkFailure(error: unknown): never {
  const path = window.location.pathname;
  if (window.sessionStorage.getItem(CHUNK_RELOAD_STAMP) === path) throw error;
  window.sessionStorage.setItem(CHUNK_RELOAD_STAMP, path);
  window.location.reload();
  throw error;
}

// One lazy component per route loader; import.meta-like dynamic chunks are
// preserved exactly as before (lazy() at module scope, memoized by path).
// NOTE (type-level only): routes.ts types loaders as `() => Promise<{ default:
// unknown }>` to stay importable by plain Node; the assertion hands React.lazy
// its expected component default without changing runtime behavior.
const routedComponents = appRoutes.map((route) => ({
  path: route.path,
  Component: lazy(() =>
    (
      route.loader as () => Promise<{
        default: ComponentType<Record<string, never>>;
      }>
    )().catch(recoverFromChunkFailure),
  ),
}));

function NotFound() {
  const location = useLocation();

  return (
    <div className="flex-1 flex items-center justify-center px-4 py-14 animate-fade-in">
      <div className="w-full max-w-3xl px-4 sm:px-6 text-center">
        <div
          className="inline-flex items-center rounded-full border px-3 py-1 text-xs mb-5"
          style={{
            borderColor: "rgba(76, 110, 245, 0.2)",
            backgroundColor: "rgba(76, 110, 245, 0.06)",
            color: "var(--color-primary-700)",
          }}
        >
          {location.pathname}
        </div>

        <h1
          className="text-[4.8rem] sm:text-[6.4rem] leading-none m-0"
          style={{
            color: "var(--text-primary)",
            fontFamily: '"DatatypeHero", "SpaceGrotesk", sans-serif',
          }}
        >
          404
        </h1>

        <p
          className="text-2xl sm:text-3xl mt-3 mb-2"
          style={{
            color: "var(--text-primary)",
            fontFamily: '"DMSansBrand", "SpaceGrotesk", sans-serif',
          }}
        >
          Route not found
        </p>

        <p
          className="text-sm sm:text-base max-w-xl mx-auto mb-6 leading-7"
          style={{ color: "var(--text-tertiary)" }}
        >
          This path is not available in the current build. Check the URL or
          return to the homepage to open another tool.
        </p>

        <Link
          to="/"
          className="inline-flex min-h-6 items-center gap-2 text-sm font-medium no-underline"
          style={{ color: "var(--color-primary-700)" }}
        >
          <ArrowLeft size={16} />
          <span>Return home</span>
        </Link>
      </div>
    </div>
  );
}

function LoadingFallback() {
  return (
    <div className="flex-1 flex items-center justify-center">
      <div className="flex flex-col items-center gap-3">
        <div
          className="w-8 h-8 border-3 border-t-transparent rounded-full animate-spin"
          style={{
            borderColor: "var(--border-color)",
            borderTopColor: "transparent",
          }}
        />
        <p style={{ color: "var(--text-tertiary)" }} className="text-sm">
          Loading...
        </p>
      </div>
    </div>
  );
}

export default function App() {
  // Preload fonts on app init so they're ready when user navigates to a creator page
  useEffect(() => {
    loadAllFonts().catch((err) => {
      console.warn("Font preloading failed (fonts will load on demand):", err);
    });
  }, []);

  return (
    <>
      <StatusAnnouncer />
      <ModelConsentDialog />
      <Header />
      <main className="flex-1">
        <Suspense fallback={<LoadingFallback />}>
          <Routes>
            {routedComponents.map(({ path, Component }) => (
              <Route key={path} path={path} element={<Component />} />
            ))}
            <Route path="*" element={<NotFound />} />
          </Routes>
        </Suspense>
      </main>
      <Footer />
    </>
  );
}
