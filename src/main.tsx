import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
// Fonts are bundled with the app so they work offline (no font CDN).
import "@fontsource-variable/inter";
import "@fontsource/opendyslexic/400.css";
import "@fontsource/opendyslexic/700.css";
import "@fontsource/atkinson-hyperlegible/400.css";
import "@fontsource/atkinson-hyperlegible/700.css";
import "./styles.css";
import { applyPrefs, loadLocalPrefs } from "./lib/prefs";
import { App } from "./App";

// Apply the saved look before the first paint, so dark mode never flashes white.
applyPrefs(loadLocalPrefs());

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
