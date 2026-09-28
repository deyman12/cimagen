import { defineConfig } from "vitest/config";

// C2 unit layer: deterministic, browser-free tests for pure converter logic
// (see audits/testing/05). Deliberately separate from Playwright, which owns
// all browser/application flows. Run with `npm run test:unit`; `npm test`
// still runs only the browser suite against the production build.
export default defineConfig({
  test: {
    environment: "node",
    include: ["tests/unit/**/*.test.ts"],
  },
});
