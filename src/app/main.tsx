import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { HelmetProvider } from "react-helmet-async";
import { ThemeProvider } from "./providers/ThemeContext.tsx";
import App from "./App.tsx";
import { installModelFetchGate } from "../shared/model/modelGate.ts";
import "../index.css";

// QL-2: patched before the first render so no module can fetch a model byte
// without the consent gate seeing it first.
installModelFetchGate();

// NOTE: `!` — the legacy JS passed `document.getElementById("root")`
// (possibly null) straight to createRoot; index.html always ships the node,
// so runtime behavior is unchanged.
createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <HelmetProvider>
      <BrowserRouter basename="/cimagen/">
        <ThemeProvider>
          <App />
        </ThemeProvider>
      </BrowserRouter>
    </HelmetProvider>
  </StrictMode>,
);
