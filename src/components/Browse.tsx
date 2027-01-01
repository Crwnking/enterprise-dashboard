import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { CATEGORIES, DEPARTMENTS } from "../lib/taxonomy";
import { plural, showMore } from "../lib/format";
import { moving, pressed } from "../lib/motion";
import { Icon } from "./Icon";
import { Marker } from "./Marker";
import { Unroll } from "./Unroll";

export interface BrowseRow { key: string; category: string; /** lower-case words to search */ hay: string }
export interface Filter<T> { id: string; label: string; test: (row: T) => boolean; /** offered only while something fits it, or while it is the one chosen */ rare?: boolean }

const STEP = 50;

/** A small product picture. A missing one leaves a plain box. */
export function Thumb({ src }: { src: string | null }) {
  const [broken, setBroken] = useState(false);
  return (
    <span className="thumb" aria-hidden="true">
      {src && !broken
        ? <img src={src} alt="" width={48} height={48} loading="lazy" decoding="async"
               referrerPolicy="no-referrer" onError={() => setBroken(true)} />
        : <Icon name="products" size={20} />}
    </span>
  );
}

/** On a page of history that was made by opening an item, so going back is the same as closing it. */
export const OPENED = { opened: true };

/**
 * Search, one filter and a category over a long list, 50 rows at a time. The filter and the open item live in the
 * address (?show=out&item=…), so Home can link straight to a filter, and Back on a phone closes the item and keeps
 * the place in the list. The first filter is the one that shows everything. `noun` is for one: "item".
 * On a wide screen the open item sits beside the list, which stays where it is; on a phone it opens under its row.
 */
export function Browse<T extends BrowseRow>({ rows, filters, noun, columns, face, cells, detail, scanned = 0 }: {
  rows: T[]; filters: Filter<T>[]; noun: string;
  /** headings for what `cells` shows, on a screen wide enough for a table */
  columns: string[];
  face: (r: T) => { image: string | null; name: string; sub: ReactNode };
  cells: (r: T) => ReactNode;
  detail: (r: T) => ReactNode;
  /** goes up when a scan opened an item: words typed in the search would hide it, so they go */
  scanned?: number;
}) {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const madeByOpening = (useLocation().state as typeof OPENED | null)?.opened === true;
  const [words, setWords] = useState("");
  const [limit, setLimit] = useState(STEP);
  const show = filters.find((f) => f.id === params.get("show")) ?? filters[0]!;
  // The open row stays in its list until it is closed, even once it no longer fits the filter: saving a count under
  // "Never counted" must not make the item and its "Saved" message vanish. Choosing another filter closes it.
  const open = params.get("item");
  const category = params.get("category") ?? "";

  const set = (name: string, value: string) => {
    setLimit(STEP);
    setClosing(null);
    setParams((p) => { p.delete("item"); if (value) p.set(name, value); else p.delete(name); return p; }, { replace: true });
  };
  /** The panel slides in when a tap or click first opens it, not each time another row is picked, nor for the keyboard. */
  const [slide, setSlide] = useState(false);
  /** The item being closed keeps its row until it has rolled up, even when it no longer fits the filter. */
  const [closing, setClosing] = useState<string | null>(null);
  /** Going back takes a moment, and a second press in it would go back again, out of the page. */
  const leaving = useRef(false);
  const toggle = (key: string, byPointer = false) => {
    setSlide(byPointer && open === null);
    setClosing(open);
    if (open !== key) setParams((p) => { p.set("item", key); return p; }, { replace: open !== null, state: open === null || madeByOpening ? OPENED : null });
    else if (madeByOpening) { if (!leaving.current) { leaving.current = true; setTimeout(() => { leaving.current = false; }, 500); navigate(-1); } }
    else setParams((p) => { p.delete("item"); return p; }, { replace: true });
  };

  const list = useRef<HTMLUListElement>(null);
  const [lastScan, setLastScan] = useState(scanned);
  if (scanned !== lastScan) { setLastScan(scanned); setWords(""); setLimit(STEP); setClosing(null); }

  /** Closing from inside the open item would leave the keyboard nowhere, so it goes back to the item's row first. */
  const close = () => {
    if (!open) return;
    list.current?.querySelector<HTMLElement>('[aria-expanded="true"]')?.focus({ preventScroll: true });
    toggle(open);
  };

  // What to use first in an open item has to be on screen. With large text it can be below it, so a tap would seem to do nothing.
  const more = useRef<HTMLDivElement>(null);
  const bringIntoView = () => {
    more.current?.firstElementChild?.scrollIntoView?.({ block: "nearest", behavior: moving() && pressed() ? "smooth" : "instant" });
  };
  useEffect(bringIntoView, [open, scanned]);

  const found = useMemo(() => {
    const want = words.toLowerCase().split(/\s+/).filter(Boolean);
    return rows.filter((r) => (!category || r.category === category || r.category.slice(0, 2) === category) && want.every((w) => r.hay.includes(w)));
  }, [rows, words, category]);
  const counts = useMemo(() => filters.map((f) => found.filter(f.test).length), [filters, found]);
  const shown = useMemo(() => found.filter((r) => show.test(r) || r.key === open || r.key === closing), [found, show, open, closing]);
  const offered = useMemo(() => new Set(filters.filter((f) => !f.rare || rows.some(f.test))), [filters, rows]);
  const used = useMemo(() => new Set(rows.map((r) => r.category)), [rows]);
  /**
   * An open item further down than the rows shown comes first, as after a scan or a reload. Drawing every row above it
   * would freeze a phone when the list is long.
   */
  const pinned = shown.slice(limit).find((r) => r.key === (open ?? closing));
  const drawn = pinned ? [pinned, ...shown.slice(0, limit)] : shown.slice(0, limit), left = shown.length - drawn.length;

  return (
    <>
      <div className="controls">
        <div className="search">
          <Icon name="search" size={18} />
          <input className="input" type="search" placeholder="Name, maker, code or barcode" aria-label={`Search ${noun}s`}
                 value={words} onChange={(e) => { setWords(e.target.value); setLimit(STEP); }} />
        </div>
        <div className="pick">
          <select className="input" aria-label="Category" value={category} onChange={(e) => set("category", e.target.value)}>
            <option value="">All categories</option>
            {DEPARTMENTS.map((d) => {
              const inside = CATEGORIES.filter((c) => c.code.startsWith(d.code) && used.has(c.code));
              return inside.length > 0 && (
                <optgroup key={d.code} label={d.name}>
                  {inside.length > 1 && <option value={d.code}>All {d.name}</option>}
                  {inside.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}
                </optgroup>
              );
            })}
          </select>
          <Icon name="open" size={16} />
        </div>
      </div>
      <div className="seg filters" role="group" aria-label="Show">
        {filters.map((f, i) => (offered.has(f) || f === show) && (
          <button key={f.id} aria-pressed={f === show} onClick={() => set("show", i ? f.id : "")}>
            {f.label} <span className="num">{counts[i]!.toLocaleString("en-GB")}</span>
          </button>
        ))}
        <Marker />
      </div>
      <p className="sr-only" role="status">{plural(shown.length, noun)}</p>
      {shown.length === 0 ? <p className="empty">
        {rows.length ? `No ${noun}s match. Try fewer words or another filter.`
          : <>No {noun}s yet. They come in from the website by themselves.<br /><Link className="btn small" to="/sync">Check that it's working</Link></>}
      </p> : (
        <ul ref={list} onKeyDown={(e) => { if (e.key === "Escape") close(); }} className={`items beside of-${noun}${shown.some((r) => r.key === open) ? " open" : ""}${slide ? " slide" : ""}`} aria-label={`List of ${noun}s`}>
          <li className="items-head" aria-hidden="true"><span />{[noun[0]!.toUpperCase() + noun.slice(1), ...columns].map((c) => <span key={c}>{c}</span>)}</li>
          {drawn.map((r) => {
            const f = face(r);
            return (
              <li key={r.key}>
                <button className="item" aria-expanded={open === r.key} onClick={(e) => toggle(r.key, e.detail > 0)}>
                  <Thumb src={f.image} />
                  <span className="item-main">
                    <span className="item-title">{f.name}</span>
                    {f.sub && <span className="muted small">{f.sub}</span>}
                  </span>
                  {cells(r)}
                  <span className="turn"><Icon name="open" size={18} /></span>
                </button>
                <Unroll open={open === r.key} onOpened={bringIntoView} onGone={() => setClosing((k) => (k === r.key ? null : k))}>
                  <div className="item-more">
                    <div className="panel">
                      <div className="panel-head">
                        <Thumb src={f.image} />
                        <div><p className="panel-title">{f.name}</p>{f.sub && <p className="muted small">{f.sub}</p>}</div>
                        <button className="icon-btn plain" aria-label="Close" onClick={close}><Icon name="close" size={18} /></button>
                      </div>
                      <div className="panel-body" ref={open === r.key ? more : undefined}>{detail(r)}</div>
                    </div>
                  </div>
                </Unroll>
              </li>
            );
          })}
        </ul>
      )}
      {left > 0 && (
        <button className="btn more" onClick={() => setLimit(limit + STEP)}>
          {showMore(STEP, left)}
        </button>
      )}
    </>
  );
}
