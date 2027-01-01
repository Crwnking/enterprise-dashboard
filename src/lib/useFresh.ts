import { useEffect } from "react";

/** Loads now, then every minute, and as soon as the screen is looked at again or the internet is back. */
export function useFresh(load: () => void) {
  useEffect(() => {
    load();
    const timer = window.setInterval(load, 60_000);
    window.addEventListener("online", load);
    document.addEventListener("visibilitychange", load);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("online", load);
      document.removeEventListener("visibilitychange", load);
    };
  }, [load]);
}
