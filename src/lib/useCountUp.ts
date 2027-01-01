import { useEffect, useRef, useState } from "react";

/**
 * Counts a number up from where it was to its new value.
 * Returns the final value straight away when animation is off.
 */
export function useCountUp(target: number, animate: boolean, ms = 280): number {
  const [shown, setShown] = useState(animate ? 0 : target);
  const from = useRef(animate ? 0 : target);

  useEffect(() => {
    if (!animate) {
      from.current = target;
      setShown(target);
      return;
    }
    const start = performance.now();
    const begin = from.current;
    let frame = 0;
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / ms);
      const eased = 1 - Math.pow(1 - t, 3);
      setShown(Math.round(begin + (target - begin) * eased));
      if (t < 1) frame = requestAnimationFrame(tick);
      else from.current = target;
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [target, animate, ms]);

  return shown;
}
