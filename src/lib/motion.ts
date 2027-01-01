/** What every movement made in code asks first. The rest are in styles.css, behind the same data-anim switch. */
import { flushSync } from "react-dom";

export const EASE_OUT = "cubic-bezier(0.23, 1, 0.32, 1)";
const EASE_IN_OUT = "cubic-bezier(0.77, 0, 0.175, 1)";

/** Movement is allowed: the app's own switch, else the device's setting. applyPrefs() keeps the answer on <html>. */
export const moving = () => document.documentElement.dataset.anim === "on";

/** Where a finger or the mouse last pressed, or null once a key is used: for the keyboard, things are simply there. */
let press: { x: number; y: number } | null = null;
addEventListener("pointerdown", (e) => { press = { x: e.clientX, y: e.clientY }; }, true);
addEventListener("keydown", () => { press = null; }, true);
export const pressed = () => press;

/** Makes a change of colour spread across the page in a circle from where it was pressed. */
export function spread(change: () => void) {
  const at = press;
  if (!at || !moving() || !document.startViewTransition) return change();
  const far = Math.hypot(Math.max(at.x, innerWidth - at.x), Math.max(at.y, innerHeight - at.y));
  const circle = (r: number) => `circle(${r}px at ${at.x}px ${at.y}px)`;
  document.startViewTransition(() => flushSync(change)).ready
    .then(() => document.documentElement.animate({ clipPath: [circle(0), circle(far)] },
      { duration: 420, easing: EASE_IN_OUT, pseudoElement: "::view-transition-new(root)" }))
    .catch(() => {}); // Skipped, as when another colour is pressed at once. The change itself is already made.
}
