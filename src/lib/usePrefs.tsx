import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { applyPrefs, loadLocalPrefs, motionAllowed, sanitisePrefs, saveLocalPrefs, type Prefs } from "./prefs";

interface PrefsApi {
  prefs: Prefs;
  update(change: Partial<Prefs>): void;
  /** Animation allowed right now (app switch, else the device's reduce-motion setting). */
  motion: boolean;
}

const Ctx = createContext<PrefsApi | null>(null);

export function PrefsProvider({ children }: { children: ReactNode }) {
  const [prefs, setPrefs] = useState<Prefs>(loadLocalPrefs);
  const [deviceTick, setTick] = useState(0);
  /** The newest choice, so quick changes build on each other before the screen redraws. */
  const current = useRef(prefs);

  useLayoutEffect(() => applyPrefs(prefs), [prefs, deviceTick]);

  // Follow the device live, when it is set to reduce motion or turns dark in the evening.
  useEffect(() => {
    const settings = ["(prefers-reduced-motion: reduce)", "(prefers-color-scheme: dark)"].map((q) => matchMedia(q));
    const on = () => setTick((t) => t + 1);
    settings.forEach((s) => s.addEventListener("change", on));
    return () => settings.forEach((s) => s.removeEventListener("change", on));
  }, []);

  const update = useCallback((change: Partial<Prefs>) => {
    const next = sanitisePrefs({ ...current.current, ...change });
    current.current = next;
    // Before the screen redraws, so the marker in Settings measures the new text size and glides to the right place.
    applyPrefs(next);
    setPrefs(next);
    saveLocalPrefs(next);
  }, []);

  return <Ctx.Provider value={{ prefs, update, motion: motionAllowed(prefs) }}>{children}</Ctx.Provider>;
}

export function usePrefs(): PrefsApi {
  const v = useContext(Ctx);
  if (!v) throw new Error("usePrefs outside PrefsProvider");
  return v;
}
