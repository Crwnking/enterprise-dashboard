/// <reference types="vitest/config" />
import { readFileSync, readdirSync } from "node:fs";
import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";

/** The fonts and libraries in the build ask for their licences to travel with them, so each one's own file goes along. */
const WITH_LICENCE = ["@fontsource-variable/inter", "@fontsource/opendyslexic", "@fontsource/atkinson-hyperlegible", "react", "react-dom", "scheduler", "react-router", "workbox-core"];
const licences = (): Plugin => ({
  name: "licences",
  apply: "build",
  generateBundle() {
    this.emitFile({ type: "asset", fileName: "licences/NOTICE.md", source: readFileSync("NOTICE.md", "utf8") });
    for (const name of WITH_LICENCE) {
      const folder = `node_modules/${name}`, file = readdirSync(folder).find((f) => /^licen[cs]e/i.test(f));
      if (!file) throw new Error(`${name} has no licence file`);
      this.emitFile({ type: "asset", fileName: `licences/${name.replace(/^@.*\//, "")}.txt`, source: readFileSync(`${folder}/${file}`, "utf8") });
    }
  },
});

export default defineConfig({
  // The app reads no settings from the environment, so none can end up in a build by accident.
  envDir: false,
  // Older targets rewrite light-dark() so "White and black" comes out all white.
  build: { cssTarget: ["chrome123", "safari17.5", "firefox120"] },
  plugins: [
    react(),
    licences(),
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: ["icon.svg"],
      manifest: {
        name: "Enterprise Dashboard",
        short_name: "Dashboard",
        description: "Sales, stock, purchasing and prices for a small shop. A demo with made-up numbers.",
        theme_color: "#000000",
        background_color: "#ffffff",
        display: "standalone",
        start_url: "/",
        icons: [{ src: "icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any maskable" }],
      },
      workbox: {
        globPatterns: ["**/*.{js,css,html,svg,woff2}"],
        navigateFallback: "/index.html",
        navigateFallbackDenylist: [/^\/licences\//],
      },
    }),
  ],
  server: { port: 5173, strictPort: true },
  test: { environment: "jsdom", testTimeout: 30_000, globals: false, setupFiles: ["src/test/setup.ts"] },
});
