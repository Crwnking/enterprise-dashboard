import { useCallback, useLayoutEffect, useRef } from "react";
import { moving, pressed } from "../lib/motion";

/** How much of the next choice shows at the edge of a row that slides sideways, in pixels. */
const PEEK = 32;

/**
 * The black shape behind what is chosen, last inside its row or menu. It glides to a choice that was pressed, and is
 * simply there for the keyboard, on first paint and after anything changes size. It turns what it covers inside out
 * (styles.css), so words can be read all the way along. Where nothing can be measured the row isn't marked, and the
 * chosen one has a plain black background instead.
 */
export function Marker({ on = '[aria-pressed="true"]' }: { on?: string }) {
  const self = useRef<HTMLSpanElement>(null);
  const last = useRef<{ item: Element | null; at: string }>({ item: null, at: "" });

  const place = useCallback(() => {
    const marker = self.current!, row = marker.parentElement!, was = last.current;
    const item = row.querySelector(on), size = item?.getBoundingClientRect();
    if (!item || !size?.width) {
      delete row.dataset.marked;
      last.current = { item: null, at: "" };
      return;
    }
    const edge = row.getBoundingClientRect();
    const x = size.left - edge.left - row.clientLeft + row.scrollLeft, y = size.top - edge.top - row.clientTop + row.scrollTop;
    const at = [x, y, size.width, size.height].map((n) => n.toFixed(1)).join();
    last.current = { item, at };
    if (at === was.at) return;
    // A glide already on its way carries on to the new place, as when a font arrives and moves everything a little.
    const glide = item === was.item ? !!marker.getAnimations?.().length : !!was.item && !!pressed();
    row.dataset.marked = "";
    Object.assign(marker.style, {
      transition: glide ? "" : "none", transform: `translate(${x}px, ${y}px)`, width: `${size.width}px`, height: `${size.height}px`,
    });
    // Only the row slides, never the page, so not scrollIntoView().
    const room = row.clientWidth;
    if (row.scrollWidth > room && (x < row.scrollLeft + PEEK || x + size.width > row.scrollLeft + room - PEEK))
      row.scrollTo?.({ left: x - (room - size.width) / 2, behavior: glide && moving() ? "smooth" : "instant" });
  }, [on]);

  useLayoutEffect(place);
  useLayoutEffect(() => {
    if (typeof ResizeObserver === "undefined") return;
    const row = self.current!.parentElement!, watch = new ResizeObserver(place);
    [row, ...row.children].forEach((e) => { if (e !== self.current) watch.observe(e); });
    return () => watch.disconnect();
  }, [place]);

  return <span ref={self} className="marker" aria-hidden="true" />;
}
