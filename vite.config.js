import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { hashPublicAssetsPlugin } from "./scripts/hashPublicAssets.js";

export default defineConfig({
  base: "/cimagen/",
  plugins: [hashPublicAssetsPlugin(), react(), tailwindcss()],
  optimizeDeps: {
    exclude: [],
  },
  server: {
    fs: {
      strict: true,
      allow: [".."],
    },
  },
});
