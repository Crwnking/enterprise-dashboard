import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { EASE_OUT, moving, pressed } from "../lib/motion";

/**
 * Opens and closes what's inside by rolling it out under what is above, so the page doesn't jump. Closing is quicker.
 * It animates height, because what's below has to move too. Nothing moves when it is open from the start, for the
 * keyboard, or where it takes up no room (the panel beside a list on a laptop).
 * `byItself`: it opens because something happened, like losing the internet, not because someone pressed.
 */
export function Unroll({ open, byItself = false, onOpened, onGone, children }: {
  open: boolean; byItself?: boolean; onOpened?: () => void; onGone?: () => void; children: ReactNode;
}) {
  const box = useRef<HTMLDivElement>(null);
  const running = useRef<Animation | null>(null);
  const first = useRef(true);
  /** What was inside, still shown while it closes. */
  const kept = useRef(children);
  const [here, setHere] = useState(open);
  if (open) {
    kept.current = children;
    if (!here) setHere(true);
  }

  useLayoutEffect(() => {
    const el = box.current, opening = first.current;
    first.current = false;
    if (!el || opening) return;
    const from = open && !running.current ? 0 : el.getBoundingClientRect().height;
    running.current?.cancel();
    running.current = null;
    el.style.overflow = "";
    const to = open ? el.offsetHeight : 0;
    const gone = () => { setHere(false); onGone?.(); };
    if (!el.animate || from === to || !moving() || !(byItself || pressed())) { if (!open) gone(); return; }
    el.style.overflow = "clip";
    const run = running.current = el.animate({ height: [`${from}px`, `${to}px`] },
      { duration: open ? 220 : 140, easing: EASE_OUT, fill: open ? "none" : "forwards" });
    run.onfinish = () => {
      running.current = null;
      if (!open) return gone();
      el.style.overflow = "";
      onOpened?.();
    };
  }, [open]);

  return here ? <div ref={box} className="unroll" inert={!open}>{open ? children : kept.current}</div> : null;
}
