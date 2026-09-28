import { defineConfig } from "@playwright/test";

// CimaGen browser tests run against the PRODUCTION build served by
// `vite preview` under the real /cimagen/ base path — same artifact shape
// as GitHub Pages, per docs/development.md ("built app, not the dev server").
//
// Browser: system Chrome via Playwright's "chrome" channel by default
// (no extra browser download). In CI install Playwright's own Chromium and
// set PW_CHANNEL="" (empty) to select it; PW_CHANNEL=<x> overrides directly.

const channel =
  process.env.PW_CHANNEL === undefined
    ? "chrome"
    : process.env.PW_CHANNEL || undefined;

export default defineConfig({
  testDir: "./",
  // tests/unit/** are Vitest (C2) specs, matched by Playwright's default
  // *.test.ts pattern — excluded here so the browser runner never picks them up.
  testIgnore: ["**/helpers/**", "**/fixtures/**", "**/unit/**"],
  globalSetup: "./helpers/global-setup.ts",
  timeout: 90_000,
  expect: { timeout: 15_000 },
  fullyParallel: true,
  workers: process.env.CI ? 2 : undefined,
  retries: process.env.CI ? 2 : 0,
  reporter: [["list"], ["html", { open: "never", outputFolder: "../playwright-report" }]],
  outputDir: "../test-results",
  use: {
    baseURL: "http://localhost:4611",
    channel,
    viewport: { width: 1280, height: 900 },
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    video: "off",
  },
  projects: [{ name: "chromium" }],
  webServer: {
    command: "npm run preview -- --port 4611 --strictPort",
    url: "http://localhost:4611/cimagen/",
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
  },
});
