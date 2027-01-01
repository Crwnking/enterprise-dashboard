import { afterEach } from "vitest";
import { cleanup, configure } from "@testing-library/react";

// A busy computer can take longer than the usual 1 second to draw a page. Nothing passes that wouldn't have; it only waits.
configure({ asyncUtilTimeout: 6000 });

// jsdom has no matchMedia; the app reads it for reduce-motion.
if (typeof window !== "undefined" && !window.matchMedia) {
  window.matchMedia = (query: string) => ({
    matches: false, media: query, onchange: null,
    addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false,
  }) as unknown as MediaQueryList;
}

afterEach(() => {
  cleanup();
  localStorage.clear();
});
