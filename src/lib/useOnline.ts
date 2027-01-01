import { useEffect, useState } from "react";
import { source } from "./source";

/** True while the device says it has a connection. */
export function useOnline(): boolean {
  const [online, setOnline] = useState(() => (typeof navigator === "undefined" ? true : navigator.onLine));
  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    return () => {
      window.removeEventListener("online", on);
      window.removeEventListener("offline", off);
    };
  }, []);
  return online;
}

/** True while something can be saved: with a connection, or always in the demo, which saves nothing anywhere. */
export const useCanSave = (): boolean => useOnline() || source.sample;
