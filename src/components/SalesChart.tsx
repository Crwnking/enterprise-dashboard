import { useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { money, shortMoney } from "../lib/format";
import type { Channel } from "../lib/sales";
import { roundUp } from "./widgets";

export interface Slot {
  key: string;
  /** under the bar, where there is room */
  name: string;
  /** read out, and above the chart: "Wed 3 Dec 2026" */
  title: string;
  /** null = still to come, or, with `why`, not known. A channel left out isn't in yet. */
  now: Partial<Record<Channel, number>> | null;
  why?: string;
  /** null = the earlier time has no such day: February has no 31st */
  before: number | null;
}

export const CHANNEL_NAME: Record<Channel, string> = { shop: "Shop", online: "Online", cafe: "Cafe" };

/**
 * One bar for each day, week, month or hour, split by channel: solid is the shop, grey is online, outlined is the cafe.
 * The short line across a bar is the earlier time. A month of days is too fine for a finger, so the whole chart is one
 * control: slide along it, or use the arrow keys, and the figures above it follow. A mouse click opens the sales behind a bar.
 */
export function SalesChart({ slots, channels, label, beforeName, every, start, onOpen, openWords }: {
  slots: Slot[]; channels: Channel[]; label: string; beforeName: string;
  /** a name under every so many bars */
  every: number;
  /** the bar shown first; the newest one unless given */
  start?: number;
  onOpen: (i: number) => void;
  openWords: (s: Slot) => string;
}) {
  const plot = useRef<HTMLDivElement>(null);
  const lastIn = slots.reduce((best, s, i) => (s.now ? i : best), 0);
  const [chosen, setChosen] = useState<number | null>(null);
  const at = Math.min(chosen ?? start ?? lastIn, slots.length - 1), slot = slots[at]!;

  const total = (s: Slot) => channels.reduce((n, c) => n + (s.now?.[c] ?? 0), 0);
  const side = (s: Slot, sign: 1 | -1) => channels.reduce((n, c) => n + Math.max(0, sign * (s.now?.[c] ?? 0)), 0);
  const highest = Math.max(0, ...slots.flatMap((s) => [side(s, 1), s.before ?? 0])), lowest = Math.max(0, ...slots.flatMap((s) => [side(s, -1), -(s.before ?? 0)]));
  const top = roundUp(highest), bottom = lowest ? roundUp(lowest) : 0, whole = top + bottom, share = (v: number) => `${(v / whole) * 100}%`;
  const lines: [number, boolean][] = [[top, true], [top / 2, bottom / whole < 0.65], [0, true], ...(bottom ? [[-bottom, bottom / whole > 0.12] as [number, boolean]] : [])];

  const from = (e: PointerEvent) => {
    const box = plot.current!.getBoundingClientRect();
    return Math.max(0, Math.min(slots.length - 1, Math.floor(((e.clientX - box.left) / box.width) * slots.length)));
  };
  const keys = (e: KeyboardEvent) => {
    const to = { ArrowLeft: at - 1, ArrowDown: at - 1, ArrowRight: at + 1, ArrowUp: at + 1, Home: 0, End: slots.length - 1 }[e.key];
    if (e.key === "Enter" && slot.now && total(slot)) onOpen(at);
    if (to === undefined) return;
    e.preventDefault();
    setChosen(Math.max(0, Math.min(slots.length - 1, to)));
  };
  /** Not here yet, so there is no matching earlier figure either. */
  const was = !slot.now && !slot.why ? null : slot.before;
  const partly = slot.now && channels.some((c) => slot.now![c] === undefined);
  const words = slot.now ? `${money(total(slot))}${partly ? " so far" : ""}` : slot.why ?? "still to come";

  return (
    <figure className="bars-chart">
      <figcaption className="readout">
        <p className="readout-head"><b>{slot.title}</b><span className="num">{words}</span></p>
        <p className="key">
          {channels.length > 1 && channels.map((c) => <Key key={c} mark={c}>{CHANNEL_NAME[c]} {!slot.now ? "" : slot.now[c] === undefined ? "not in yet" : money(slot.now[c])}</Key>)}
          {was !== null && <Key mark="before">{beforeName} {money(was)}</Key>}
        </p>
      </figcaption>
      <div className="stage">
        <div className="scale" aria-hidden="true">
          {lines.map(([v, room]) => <span key={v} style={{ bottom: share(v + bottom) }}>{room && <b>{shortMoney(v)}</b>}</span>)}
        </div>
        <div ref={plot} className="slots" role="slider" tabIndex={0} aria-label={label} aria-orientation="horizontal" aria-valuemin={1} aria-valuemax={slots.length} aria-valuenow={at + 1}
             aria-valuetext={`${slot.title}: ${words}${was === null ? "" : `, ${beforeName.toLowerCase()} ${money(was)}`}`} onKeyDown={keys}
             onPointerDown={(e) => setChosen(from(e))} onPointerMove={(e) => { if (e.pointerType === "mouse" || e.buttons) setChosen(from(e)); }}
             onClick={(e) => { if ((e.nativeEvent as globalThis.PointerEvent).pointerType === "mouse" && slot.now && total(slot)) onOpen(at); }}
             style={{ gridTemplateColumns: `repeat(${slots.length}, minmax(0, 1fr))` }}>
          {slots.map((s, i) => {
            let up = 0, down = 0;
            return (
              <span key={i} className="slot" data-on={i === at || undefined} aria-hidden="true">
                <span className="well" style={{ ["--i" as string]: i }}>
                  {channels.map((c) => {
                    const v = s.now?.[c] ?? 0;
                    if (!v) return null;
                    const start = v > 0 ? up : down + v;
                    if (v > 0) up += v; else down += v;
                    return <i key={c} className={`fill ${c}`} style={{ bottom: share(start + bottom), height: share(Math.abs(v)) }} />;
                  })}
                  {!!s.before && <i className="was-line" style={{ bottom: share(s.before + bottom) }} />}
                </span>
                <span className="slot-name" data-extra={(i / every) % 2 === 1 || undefined}>{i % every === 0 && <span>{s.name}</span>}</span>
              </span>
            );
          })}
        </div>
      </div>
      <button type="button" className="btn small see" disabled={!slot.now || !total(slot)} onClick={() => onOpen(at)}>{openWords(slot)}</button>
    </figure>
  );
}

function Key({ mark, children }: { mark: Channel | "before"; children: ReactNode }) {
  return <span><i className={mark === "before" ? "was-key" : `fill ${mark}`} aria-hidden="true" />{children}</span>;
}

