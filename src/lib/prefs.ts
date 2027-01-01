/** The look and layout somebody chose. Saved in this browser only, and read before the first paint so the app opens looking right. */

/** Plain white, plain black, or white and black. No coloured schemes: colour is kept for what it means. */
export type Look = "system" | "white" | "black" | "mixed";
export type TextSize = "normal" | "large" | "xlarge";
export type Font = "inter" | "opendyslexic" | "atkinson";
export type Motion = "system" | "on" | "off";

export const WIDGETS = [
  "today", "week", "todo", "stock", "reorder", "sync", "profit", "year", "top",
] as const;
export type WidgetId = (typeof WIDGETS)[number];

export interface Prefs {
  look: Look;
  textSize: TextSize;
  font: Font;
  bold: boolean;
  motion: Motion;
  /** Home widgets in the order shown. Widgets left out are hidden. */
  home: WidgetId[];
}

export const DEFAULT_PREFS: Prefs = {
  look: "system",
  textSize: "normal",
  font: "inter",
  bold: false,
  motion: "system",
  home: [...WIDGETS],
};

export const LOOKS: { id: Look; name: string }[] = [
  { id: "system", name: "Match this device" },
  { id: "white", name: "White" },
  { id: "black", name: "Black" },
  { id: "mixed", name: "White and black" },
];

const STORAGE_KEY = "enterprise-dashboard.prefs";

function oneOf<T extends string>(value: unknown, allowed: readonly T[], fallback: T): T {
  return typeof value === "string" && (allowed as readonly string[]).includes(value) ? (value as T) : fallback;
}

/** Accepts anything (old versions, hand-edited storage) and returns valid prefs. */
export function sanitisePrefs(raw: unknown): Prefs {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const home = Array.isArray(r.home)
    ? [...new Set(r.home.filter((w): w is WidgetId => (WIDGETS as readonly unknown[]).includes(w)))]
    : DEFAULT_PREFS.home;
  return {
    look: oneOf(r.look, LOOKS.map((l) => l.id), DEFAULT_PREFS.look),
    textSize: oneOf(r.textSize, ["normal", "large", "xlarge"], DEFAULT_PREFS.textSize),
    font: oneOf(r.font, ["inter", "opendyslexic", "atkinson"], DEFAULT_PREFS.font),
    bold: typeof r.bold === "boolean" ? r.bold : DEFAULT_PREFS.bold,
    motion: oneOf(r.motion, ["system", "on", "off"], DEFAULT_PREFS.motion),
    home,
  };
}

export function loadLocalPrefs(): Prefs {
  try {
    return sanitisePrefs(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null"));
  } catch {
    return DEFAULT_PREFS;
  }
}

export function saveLocalPrefs(p: Prefs): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(p));
  } catch {
    /* storage full or blocked: the app still works, it just won't remember */
  }
}

/** Puts the prefs on <html> as data attributes; styles.css does the rest. */
export function applyPrefs(p: Prefs, root: HTMLElement = document.documentElement): void {
  root.dataset.look = p.look;
  root.dataset.text = p.textSize;
  root.dataset.font = p.font;
  root.dataset.bold = String(p.bold);
  root.dataset.motion = p.motion;
  root.dataset.anim = motionAllowed(p) ? "on" : "off";
  // The phone's status bar sits against the top of the page, so it takes the page's colour.
  const dark = p.look === "black" || (p.look === "system" && typeof matchMedia === "function" && matchMedia("(prefers-color-scheme: dark)").matches);
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", dark ? "#000000" : "#ffffff");
}

/** True when animation should play: the app switch wins, otherwise the device setting. */
export function motionAllowed(p: Prefs): boolean {
  if (p.motion === "on") return true;
  if (p.motion === "off") return false;
  return !(typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches);
}
