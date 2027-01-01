import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { money, plural } from "../lib/format";
import { londonToday } from "../lib/home";
import { loadProblem } from "../lib/load";
import { moreBehind, PER_PAGE, rangeWords, type Ask, type Behind, type Sale, type See } from "../lib/sales";
import { CHANNEL_NAME } from "./SalesChart";
import { Icon } from "./Icon";

const clock = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/London" });
const FEW = 5;

/** The sales a figure is made of, newest first, under their days. They add up to that figure. */
export function SalesBehind({ ask, see, title, back }: { ask: Ask; see: See; title: string; back: () => string }) {
  const [got, setGot] = useState<Behind | null>(null), [error, setError] = useState<string | null>(null), [busy, setBusy] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null), navigate = useNavigate();
  const here = useRef(true), leaving = useRef(false);
  const more = useCallback((had: Behind | null) => {
    setBusy(true); setError(null);
    moreBehind(ask, see, had)
      .then((next) => { if (here.current) setGot(next); })
      .catch((e: unknown) => { if (here.current) setError(loadProblem(e, "these sales")); })
      .finally(() => { if (here.current) setBusy(false); });
    // The parent gives this a new key for other dates or another figure.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => { here.current = true; more(null); heading.current?.focus({ preventScroll: true }); return () => { here.current = false; }; }, [more]);

  const part = see.kind === "item" || see.kind === "category";
  const [from, to] = see.kind === "days" ? [see.from, see.to] : [ask.from, ask.last];
  const left = got ? got.count + got.refunds - got.rows.length : 0;
  const days = new Map<string, Sale[]>();
  for (const s of got?.rows ?? []) { const d = londonToday(new Date(s.at)); days.set(d, [...(days.get(d) ?? []), s]); }
  return (
    <div className="behind">
      {/* Opened from the page: Back does the same, so it isn't left in the history twice. Pressed twice, it still goes back once. */}
      <Link className="btn small" to={back()} replace onClick={(e) => { if (window.history.state?.idx > 0 && !e.ctrlKey && !e.metaKey && !e.shiftKey) { e.preventDefault(); if (!leaving.current) { leaving.current = true; setTimeout(() => { leaving.current = false; }, 500); navigate(-1); } } }}><Icon name="left" size={16} /> Back to sales</Link>
      <h1 ref={heading} tabIndex={-1}>{title}</h1>
      <p className="sub muted">
        {[see.kind !== "days" && rangeWords(from, to), ask.channel !== "all" && `${CHANNEL_NAME[ask.channel]} only`].filter(Boolean).map((w) => `${w}. `)}
        {got && <><span className="num">{money(got.total_pence)}</span> from {plural(got.count, "sale")}{got.refunds > 0 && ` and ${plural(got.refunds, "refund")}`}</>}
      </p>
      {got && !got.count && !got.refunds && <p className="empty">No sales here.</p>}
      {!got && !error && <div role="status"><span className="sr-only">Loading…</span><div className="skeleton" style={{ height: 240 }} /></div>}
      {[...days].map(([day, sales]) => (
        <section key={day} aria-labelledby={`d-${day}`}>
          <h2 id={`d-${day}`} className={from === to ? "sr-only" : undefined}>{rangeWords(day, day)}</h2>
          <ul className="sales-list">{sales.map((s) => <OneSale key={idOf(s)} s={s} part={part} />)}</ul>
        </section>
      ))}
      {error && <div className="error" role="alert">{error}</div>}
      {(error || left > 0) && (
        <button className="btn" disabled={busy} onClick={() => more(got)}>{busy ? "Loading…" : error ? "Try again" : `Show ${Math.min(PER_PAGE, left)} more`}</button>
      )}
    </div>
  );
}

const idOf = (s: Sale) => s.order_id;

function OneSale({ s, part }: { s: Sale; part: boolean }) {
  const [all, setAll] = useState(false);
  const lines = part ? s.lines.filter((l) => l.fits) : s.lines, shown = all ? lines : lines.slice(0, FEW);
  const extra = s.sales_pence - s.lines.reduce((n, l) => n + l.sales_pence, 0);
  return (
    <li>
      <span className="when"><span className="num">{clock.format(new Date(s.at))}</span><span className="note">{CHANNEL_NAME[s.channel]}</span></span>
      <span className="what">
        {s.refund && <span>Refund{shown.length > 0 && " for:"}</span>}
        {shown.map((l, i) => (
          <span key={i}>{Math.abs(l.units) > 1 && <b>{Math.abs(l.units).toLocaleString("en-GB")} × </b>}{l.named ? l.title : s.channel === "online" ? "No product recorded" : "Amount typed on the till"}{lines.length > 1 && <span className="muted">, {money(l.sales_pence)}</span>}</span>
        ))}
        {lines.length > FEW && !all && <button className="btn small" onClick={() => setAll(true)}>{lines.length - FEW} more</button>}
        {!s.refund && !part && extra !== 0 && s.lines.length > 0 && <span className="muted">{extra > 0 ? "Delivery" : "Money off"}, {money(Math.abs(extra))}</span>}
        {part && s.sales_pence !== s.matched_pence && <span className="note">Part of a {money(Math.abs(s.sales_pence))} {s.refund ? "refund" : "sale"}</span>}
      </span>
      <span className="num">{money(s.matched_pence)}</span>
    </li>
  );
}
