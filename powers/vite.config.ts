import { defineConfig } from "vite";
export default defineConfig({
  base: "./", // works from any folder, including a published artifact
  build: { target: "es2022", chunkSizeWarningLimit: 1200, assetsInlineLimit: 0, modulePreload: false },
  server: { allowedHosts: [".ts.net"] },
});
