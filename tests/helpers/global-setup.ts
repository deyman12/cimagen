import { request } from "@playwright/test";

// Identity guard: `reuseExistingServer` would happily reuse ANY server on the
// preview port — a foreign app once produced 30 green-but-fake smoke runs on
// another project's vite preview. Fail the whole suite unless the served
// HTML is unmistakably CimaGen.
export default async function globalSetup() {
  const base = process.env.CIMAGEN_PREVIEW_URL ?? "http://localhost:4611";
  const ctx = await request.newContext();
  try {
    const res = await ctx.get(`${base}/cimagen/`);
    const html = await res.text();
    if (!/<title>[^<]*CimaGen/i.test(html)) {
      throw new Error(
        `Preview at ${base}/cimagen/ is not CimaGen (title mismatch). ` +
          "Stop the foreign server or use another port.",
      );
    }
  } finally {
    await ctx.dispose();
  }
}
