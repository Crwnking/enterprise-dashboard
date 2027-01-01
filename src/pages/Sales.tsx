import { useCallback, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { CATEGORIES, DEPARTMENTS } from "../lib/taxonomy";
import { usePrefs } from "../lib/usePrefs";
import { useFresh } from "../lib/useFresh";
import { ago, change, money, plural, shortDate } from "../lib/format";
import { londonToday, unread, type ReportChannel } from "../lib/home";
import { LoadError } from "../lib/load";
import {
  askOf, comparable, fairly, FIRST_DAY, gapOf, hourName, knownTo, lengths, unfinished, loadSales, PARTS, rangeWords, seeOf, stepTo,
  type Ask, type Channel, type Period, type SalesPage, type SalesResult, type See,
} from "../lib/sales";
import { CHANNEL_LABEL, Money, Trend } from "../components/widgets";
import { Icon } from "../components/Icon";
import { Marker } from "../components/Marker";
import { SalesBehind } from "../components/SalesBehind";
import { CHANNEL_NAME, SalesChart, type Slot } from "../components/SalesChart";
import { Unroll } from "../components/Unroll";

const PERIODS: [Period, string][] = [["day", "Day"], ["week", "Week"], ["month", "Month"], ["year", "Year"], ["dates", "Dates"]];
const STEP_WORDS: Record<Period, string> = { day: "day", week: "week", month: "month", year: "year", dates: "" };
const CHANNELS: ReportChannel[] = ["all", ...PARTS];
const SHORT = 10;

/** The best sellers and categories name what was sold; this says so when they can't: an amount typed on the till, or an order brought in without its products. */
const NAMELESS = "no product recorded";

export function Sales() {
  const { motion } = usePrefs();
  const [params, setParams] = useSearchParams();
  const today = londonToday();
  const address = params.toString();
  const ask = useMemo(() => askOf(new URLSearchParams(address), today), [address, today]);
  const see = seeOf(params, ask);
  const key = [ask.from, ask.to, ask.beforeFrom, ask.beforeTo, ask.channel].join();

  const [result, setResult] = useState<{ key: string; r: SalesResult } | null>(null);
  const [error, setError] = useState<{ key: string; text: string } | null>(null);
  const latest = useRef(0);
  const refresh = useCallback(() => {
    const run = ++latest.current;
    loadSales(ask)
      .then((r) => { if (run === latest.current) { setResult({ key, r }); setError(null); } })
      .catch((e: unknown) => {
        if (run !== latest.current) return;
        const why = e instanceof LoadError ? e : null;
        setError({ key, text: why?.reached ? "Couldn't load the sales. The server had a problem. This page tries again every minute."
          : "Couldn't load the sales. Check the internet connection and try again." });
      });
    // `key` says everything about `ask` that matters
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  useFresh(refresh);

  // Figures for other dates are never shown as these ones.
  const view = result?.key === key ? result.r : null;
  const problem = error?.key === key ? error.text : null;

  /** The page keeps its height while other dates load, so nothing jumps. */
  const body = useRef<HTMLDivElement>(null), [held, setHeld] = useState(0);
  const go = (next: Record<string, string | null>) => {
    if (view && body.current) setHeld(body.current.offsetHeight);
    setParams((p) => { p.delete("see"); for (const [k, v] of Object.entries(next)) if (v === null) p.delete(k); else p.set(k, v); return p; }, { replace: true });
  };
  const pickPeriod = (by: Period) => go(by === "dates" ? { by, from: ask.from, to: ask.last, on: null, with: null } : { by, on: ask.last === today ? null : ask.last, from: null, to: null, with: null });
  const linkTo = (s: string) => { const p = new URLSearchParams(address); p.set("see", s); return `?${p}`; };
  const open = (s: string) => setParams((p) => { p.set("see", s); return p; });

  /** The figures stay where they were behind the list of sales, so Back returns to the same place. */
  const place = useRef(0), pressed = useRef<HTMLElement | null>(null), was = useRef(false), seeing = see !== null;
  useLayoutEffect(() => {
    if (was.current === seeing) return;
    was.current = seeing;
    document.documentElement.scrollTop = seeing ? 0 : place.current;
    if (!seeing) pressed.current?.focus({ preventScroll: true });   // the keyboard goes back to what it opened
  }, [seeing]);
  const keep = () => { place.current = document.documentElement.scrollTop; pressed.current = document.activeElement as HTMLElement | null; };

  const earlier = stepTo(ask, -1), later = stepTo(ask, 1);
  const title = rangeWords(ask.from, ask.last);
  return (
    <>
      {see && <SalesBehind key={`${key} ${params.get("see")}`} ask={ask} see={see} title={seeTitle(see, view?.data ?? null)} back={() => { const p = new URLSearchParams(address); p.delete("see"); return `?${p}`; }} />}
      <div hidden={seeing} onClickCapture={keep}>
        <div className="page-head">
          <div>
            <h1>Sales</h1>
            <p className="sub">
              {title} against {rangeWords(ask.beforeFrom, ask.beforeTo)}
              {view?.data.until && <>, both up to {view.data.until}</>}
              {view?.source === "live" && <>. Updated {ago(view.fetchedAt)}</>}
            </p>
          </div>
        </div>

        <div className="controls">
          <div className="pickers">
            <div className="seg" role="group" aria-label="Period">
              {PERIODS.map(([by, name]) => <button key={by} aria-pressed={ask.by === by} onClick={() => pickPeriod(by)}>{name}</button>)}
              <Marker />
            </div>
            {ask.by === "dates" && <Dates ask={ask} today={today} onPick={(from, to) => go({ from, to })} />}
          </div>
          <div className="step">
            {ask.by !== "dates" && <>
              <button className="icon-btn" disabled={!earlier} onClick={() => go({ on: earlier })} aria-label={`Earlier ${STEP_WORDS[ask.by]}`}><Icon name="left" /></button>
              <button className="icon-btn" disabled={!later} onClick={() => go({ on: later && stepsToNow(ask.by, later, today) ? null : later })} aria-label={`Later ${STEP_WORDS[ask.by]}`}><Icon name="right" /></button>
            </>}
            {ask.by !== "year" && (
              <span className="pick">
                <select className="input" aria-label="Compare with" value={ask.against} onChange={(e) => go({ with: e.target.value })}>
                  <option value="before">vs {beforeWords(ask.by)}</option>
                  <option value="year">vs last year</option>
                </select>
                <Icon name="open" size={18} />
              </span>
            )}
          </div>
          <div className="seg" role="group" aria-label="Channel">
            {CHANNELS.map((c) => (
              <button key={c} aria-pressed={ask.channel === c} onClick={() => go({ ch: c === "all" ? null : c })}>{c === "all" ? "All" : CHANNEL_LABEL[c]}</button>
            ))}
            <Marker />
          </div>
        </div>

        <Unroll byItself open={view?.source === "cached"}>
          <p className="notice" role="status">Showing the copy saved {ago(view?.fetchedAt ?? null)}. It will update when the connection is back.</p>
        </Unroll>
        <Unroll byItself open={!!problem}><div className="error" role="alert">{problem}</div></Unroll>

        <div ref={body} style={{ minHeight: view || problem ? undefined : held }} aria-busy={!view && !problem}>
          {view ? <Figures view={view} ask={ask} motion={motion} open={(s) => { keep(); open(s); }} linkTo={linkTo} /> : !problem && <Loading />}
        </div>
      </div>
    </>
  );
}

/** Stepping forward to the one that is still going leaves the date out of the address, so it moves on by itself tomorrow. */
const stepsToNow = (by: Period, on: string, today: string) => askOf(new URLSearchParams({ by, on }), today).last === today;

const beforeWords = (by: Period) => ({ day: "week before", week: "week before", month: "month before", year: "last year", dates: "days before" })[by];

const Loading = () => (
  <div role="status">
    <span className="sr-only">Loading…</span>
    <div className="skeleton" style={{ height: 52, width: "min(60%, 16rem)" }} /><br />
    <div className="skeleton" style={{ height: 220 }} />
  </div>
);

/** Two dates. The page moves once both are real days, in order, up to today. */
export function Dates({ ask, today, onPick }: { ask: Pick<Ask, "from" | "last">; today: string; onPick: (from: string, to: string) => void }) {
  const [typed, setTyped] = useState<{ from: string; to: string } | null>(null);
  const shown = typed ?? { from: ask.from, to: ask.last };
  const set = (next: typeof shown) => {
    if (next.from >= FIRST_DAY && next.from <= next.to && next.to <= today) { setTyped(null); onPick(next.from, next.to); } else setTyped(next);
  };
  return (
    <div className="two-dates">
      <label><span>From</span><input className="input date" type="date" value={shown.from} min={FIRST_DAY} max={today} onChange={(e) => set({ ...shown, from: e.target.value })} /></label>
      <label><span>to</span><input className="input date" type="date" value={shown.to} min={FIRST_DAY} max={today} onChange={(e) => set({ ...shown, to: e.target.value })} /></label>
      {typed && typed.from > typed.to && typed.to >= FIRST_DAY && <p className="note" role="status">The first date needs to be before the second.</p>}
    </div>
  );
}

function seeTitle(see: See, d: SalesPage | null): string {
  if (see.kind === "item") return d?.items.find((i) => i.key === see.key)?.title ?? "One product";
  if (see.kind === "category") return [...CATEGORIES, ...DEPARTMENTS].find((c) => c.code === see.code)?.name ?? "One category";
  if (see.kind === "hour") return `Sales between ${hourName(see.hour)} and ${hourName((see.hour + 1) % 24)}`;
  return see.kind === "days" ? `Sales, ${rangeWords(see.from, see.to)}` : see.kind === "all" && see.channel ? `${CHANNEL_NAME[see.channel]} sales` : "All sales";
}

function Figures({ view, ask, motion, open, linkTo }: { view: SalesResult; ask: Ask; motion: boolean; open: (see: string) => void; linkTo: (see: string) => string }) {
  const d = view.data, ch = d.channel, at = new Date(view.fetchedAt).getTime();
  const now = d.now[ch], before = d.before[ch], versus = rangeWords(d.before_from, d.before_to);
  const some = PARTS.filter((c) => d.on_record[c]);
  if (!some.length) return <p className="empty">No sales have been brought in yet. They appear here once the website and the till are connected.</p>;
  const full = Math.max(1, d.now.all.sales_pence, ...PARTS.map((c) => d.now[c].sales_pence));
  const shown = ch === "all" ? some : some.filter((c) => c === ch), gaps = shown.map((c) => gapOf(d, c, at)), known = gaps.some((g) => g === null);
  const old = shown.length > 0 && gaps.every((g) => g === "No records then"), whole = shown.length > 0 && shown.every((c) => (knownTo(d, c, at) ?? "") >= d.last_day), sales = d.counts.now[ch], [long, earlierLong] = lengths(d), fair = comparable(d, ch, at);
  const nothing = !shown.length ? `No ${CHANNEL_NAME[ch as Channel].toLowerCase()} sales have been brought in yet.` : old ? "The records don't go back this far." : whole ? "No sales in this time." : "These sales aren't in yet.";
  const beforeName = ask.against === "year" ? "Last year" : "Before";
  return (
    <>
      <Missing d={d} at={at} />
      <div className="home sales">
        <div className="lead"><div className="lead-in n2">
          <section className="part p-today" aria-labelledby="s-total">
            <h2 id="s-total">{ch === "all" ? "Total sales" : `${CHANNEL_NAME[ch]} sales`}</h2>
            {/* a long amount gets smaller letters, so it always fits its column */}
            <div className="figure" style={{ ["--fig" as string]: `${Math.min(17, 170 / money(now.sales_pence).length)}cqi` }}>
              {known ? <Money pence={now.sales_pence} motion={motion} className="hero num" /> : <span className="hero">{!shown.length ? "No data yet" : old ? "No records" : "Not in yet"}</span>}
              {fair && <Trend c={change(now.sales_pence, fairly(d, before.sales_pence), versus)} />}
            </div>
            <p className="note">
              {sales ? <>From <Link to={linkTo("all")}>{plural(sales, "sale")}</Link>, {money(Math.round((now.sales_pence + d.refunds_pence) / sales))} each on average{d.refunds_pence > 0 && " before refunds"}. </> : `${nothing} `}
              It was {money(before.sales_pence)} from {plural(d.counts.before[ch], "sale")}, {versus}.
              {d.refunds_pence > 0 && <> {money(d.refunds_pence)} of refunds has been taken off.</>}
              {fair && long !== earlierLong && before.sales_pence > 0 && <> The arrows compare an average day, because {plural(long, "day")} can't be set against {earlierLong}.</>}
              {unfinished(d) && <> There are no arrows until today is over, because {plural(long, "day")} can't be set against {earlierLong}.</>}
            </p>
            {ch === "all" && (
              <div className="split" aria-label="Sales by channel">
                {PARTS.map((c) => (
                  <Link className="split-row" key={c} to={linkTo(`all:${c}`)}>
                    <span>{CHANNEL_NAME[c]}</span>
                    {gapOf(d, c, at) ? <span className="muted">{gapOf(d, c, at)}</span> : (
                      <span className="split-end">
                        {comparable(d, c, at) && <Trend c={change(d.now[c].sales_pence, fairly(d, d.before[c].sales_pence), versus)} />}
                        <span className="num">{money(d.now[c].sales_pence)}</span>
                      </span>
                    )}
                    <span className="bar" aria-hidden="true">{d.now[c].sales_pence > 0 && <span className={`fill ${c}`} style={{ width: `${(d.now[c].sales_pence / full) * 100}%` }} />}</span>
                  </Link>
                ))}
              </div>
            )}
          </section>
          <section className="part" aria-labelledby="s-chart">
            <h2 id="s-chart">{ask.by === "day" ? "Through the day" : { day: "Each day", week: "Each week", month: "Each month" }[d.grain]}</h2>
            {ask.by === "day" ? <Hours d={d} beforeName={beforeName} nothing={nothing} open={open} />
              : <SalesChart key={ask.from + ask.to} label={`Sales for each ${d.grain}`} beforeName={beforeName} channels={ch === "all" ? some : [ch]} slots={slotsOf(d, ask, at)}
                            every={d.grain === "day" && d.chart.length > 14 ? 7 : d.grain === "week" ? 4 : 1}
                            onOpen={(i) => open(`days:${d.chart[i]!.from}:${d.chart[i]!.to < d.last_day ? d.chart[i]!.to : d.last_day}`)} openWords={() => `See ${d.grain === "day" ? "that day's" : `that ${d.grain}'s`} sales`} />}
          </section>
        </div></div>
        <div className="rest two">
          <BestSellers key={ask.from + ask.to + ch} d={d} fair={fair && !d.unnamed_pence && !d.before_unnamed_pence} nothing={nothing} versus={versus} linkTo={linkTo} />
          <Categories d={d} nothing={nothing} linkTo={linkTo} />
        </div>
        {ask.by !== "day" && (
          <section className="part wide" aria-labelledby="s-hours"><h2 id="s-hours">Hours of the day</h2><Hours d={d} beforeName={beforeName} nothing={nothing} open={open} /></section>
        )}
      </div>
    </>
  );
}

/** What isn't in these figures, by name and date. */
function Missing({ d, at }: { d: SalesPage; at: number }) {
  const ends = (["shop", "online"] as const).filter((c) => d.channel === "all" || c === d.channel || (c === "shop" && d.channel === "cafe"))
    .map((c) => ({ c, to: knownTo(d, c, at) })).filter((x) => (x.to ?? "") < d.last_day);
  const short = unread(d.sync.filter((s) => d.channel === "all" || (s.channel === "website") === (d.channel === "online")));
  if (!ends.length && !short) return null;
  const words = (c: "shop" | "online") => (c === "shop" ? "Shop and cafe sales" : "Online sales");
  return <p className="notice" role="status">{ends.map(({ c, to }) => (to ? `${words(c)} may be missing after ${shortDate(to)}: new ones aren't coming in.` : `${words(c)} haven't been brought in yet.`)).concat(short ?? []).join(" ")}</p>;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function slotsOf(d: SalesPage, ask: Ask, at: number): Slot[] {
  const channels: Channel[] = d.channel === "all" ? PARTS : [d.channel];
  /** The day after which a channel has nothing: a gap, not a run of £0 days. */
  const end = new Map(channels.map((c) => [c, [knownTo(d, c, at) ?? "", d.on_record[c]?.last ?? ""].sort()[1]!]));
  const [long, earlierLong] = lengths(d);
  /** A day the shorter earlier time doesn't have: the 31st, or 29 February. When the earlier time is longer, its extra days are added to the last bar, which would look like a rush. */
  const alone = (day: string, i: number) => d.grain === "day" && (long > earlierLong ? (ask.against === "year" ? day.endsWith("-02-29") : i >= earlierLong) : long < earlierLong && i === d.chart.length - 1);
  return d.chart.map((c, i) => {
    const day = Number(c.from.slice(8)), month = MONTHS[Number(c.from.slice(5, 7)) - 1]!;
    const known = c.sales ? channels.filter((x) => c.from <= end.get(x)!) : [];
    return {
      key: c.from, before: alone(c.from, i) ? null : c.before[d.channel],
      name: d.grain === "month" ? month[0]! + (d.chart.length > 8 ? "" : month.slice(1)) : ask.by === "week" ? WEEKDAYS[new Date(`${c.from}T12:00:00Z`).getUTCDay()]! : ask.by === "month" ? String(day) : `${day} ${month}`,
      title: rangeWords(c.from, c.to < d.last_day || !c.sales ? c.to : d.last_day),
      now: known.length ? Object.fromEntries(known.map((x) => [x, c.sales![x]])) : null,
      why: c.sales ? "not in yet" : undefined,
    };
  });
}

/** Refunds are left out: their hour says when someone was paid back, not when the shop was busy. */
function Hours({ d, beforeName, nothing, open }: { d: SalesPage; beforeName: string; nothing: string; open: (see: string) => void }) {
  if (!d.hours.length) return <p className="empty">{nothing}</p>;
  const first = d.hours[0]!.hour, last = d.hours.at(-1)!.hour, by = new Map(d.hours.map((h) => [h.hour, h]));
  // The whole bar is one amount, so it wears the shop's solid black, or its own channel's fill.
  const channel: Channel = d.channel === "all" ? "shop" : d.channel;
  const slots = Array.from({ length: last - first + 1 }, (_, i): Slot => {
    const hour = first + i, h = by.get(hour);
    return { key: String(hour), name: hour === 0 ? "12am" : hour === 12 ? "12pm" : hourName(hour), title: `${hourName(hour)} to ${hourName((hour + 1) % 24)}`, now: { [channel]: h?.sales_pence ?? 0 }, before: h?.before_pence ?? 0 };
  });
  const busiest = d.hours.reduce((a, b) => (b.sales_pence > a.sales_pence ? b : a));
  return (
    <>
      {busiest.sales_pence > 0 && <p className="note">Busiest from {hourName(busiest.hour)} to {hourName((busiest.hour + 1) % 24)}.</p>}
      <SalesChart key={`${d.from}${d.to}${d.channel}`} label="Sales for each hour of the day" channels={[channel]} beforeName={beforeName} slots={slots} every={slots.length > 14 ? 4 : slots.length > 7 ? 2 : 1}
                  start={busiest.hour - first} onOpen={(i) => open(`hour:${first + i}`)} openWords={() => "See that hour's sales"} />
    </>
  );
}

type Rank = "sales" | "units" | "profit";

function BestSellers({ d, fair, nothing, versus, linkTo }: { d: SalesPage; fair: boolean; nothing: string; versus: string; linkTo: (see: string) => string }) {
  const [rank, setRank] = useState<Rank>("sales"), [all, setAll] = useState(false);
  const costed = d.items.some((i) => i.profit_pence !== null);
  const by = rank === "profit" && !costed ? "sales" : rank;
  const value = (i: SalesPage["items"][number]) => (by === "units" ? i.units : by === "profit" ? i.profit_pence ?? -Infinity : i.sales_pence);
  const list = [...d.items].sort((a, b) => value(b) - value(a) || b.sales_pence - a.sales_pence).slice(0, 50), shown = all ? list : list.slice(0, SHORT);
  return (
    <section className="part" aria-labelledby="s-best">
      <div className="part-head">
        <h2 id="s-best">Best sellers</h2>
        {list.length > 1 && (
          <div className="seg small" role="group" aria-label="Rank by">
            <button aria-pressed={by === "sales"} onClick={() => setRank("sales")}>Sales</button>
            <button aria-pressed={by === "units"} onClick={() => setRank("units")}>How many</button>
            {costed && <button aria-pressed={by === "profit"} onClick={() => setRank("profit")}>Profit</button>}
            <Marker />
          </div>
        )}
      </div>
      <Covers d={d} nothing={nothing} pence={d.unnamed_pence} back={-d.only_refunded_pence} empty={!list.length} what="best sellers" />
      {shown.length > 0 && (
        <ol className="rows">
          {shown.map((i, n) => (
            <li key={i.key}>
              <Link to={linkTo(`item:${i.key}`)}>
                <span className="place num" aria-hidden="true">{n + 1}</span>
                <span className="row-main"><span className="item-title">{i.title}</span><span className="note">{by === "units" ? money(i.sales_pence) : `${i.units.toLocaleString("en-GB")} sold`} in {plural(i.orders, "sale")}</span></span>
                <span className="row-end">
                  <span className="num">{by === "units" ? i.units.toLocaleString("en-GB") : by === "profit" ? (i.profit_pence === null ? "Needs cost" : money(i.profit_pence)) : money(i.sales_pence)}</span>
                  {fair && !i.split && by !== "profit" && <Trend c={by === "units" ? change(i.units, fairly(d, i.before_units), versus) : change(i.sales_pence, fairly(d, i.before_pence), versus)} />}
                </span>
              </Link>
            </li>
          ))}
        </ol>
      )}
      {list.length > SHORT && <button className="btn small see" aria-expanded={all} onClick={() => setAll(!all)}>{all ? `Show the top ${SHORT}` : `Show the top ${list.length}`}</button>}
      {all && d.different_items > list.length && <p className="note">{plural(d.different_items, "different product")} sold in this time.</p>}
    </section>
  );
}

/** How much of the sales a list can't show, so a short list is never taken for the whole story. */
function Covers({ d, nothing, pence, back = 0, empty, what }: {
  d: SalesPage; nothing: string; /** sold, but with nothing to list it under */ pence: number; /** products that only came back, so they aren't listed */ back?: number; empty: boolean; what: string;
}) {
  const listed = d.lines_pence - pence + back, still = d.refunds_pence - d.item_refunds_pence;
  const why = what === "categories" ? <>no category{pence > 0 && d.unnamed_pence > 0 && <>: {money(Math.min(pence, d.unnamed_pence))} of it has {NAMELESS}</>}</> : NAMELESS;
  if (empty) return (
    <p className="empty">
      {!d.counts.now[d.channel] ? nothing : pence <= 0 ? "What was sold in this time has been refunded."
        : <>{d.item_refunds_pence > 0 ? "What wasn't refunded has" : "These sales have"} {what === "categories" && !d.unnamed_pence ? "no category" : NAMELESS}, so there are no {what} to show.{d.channel !== "online" && " Once the products are on the till, they appear here."}</>}
    </p>
  );
  return pence !== 0 || back > 0 || still > 0 ? (
    <p className="note">
      {pence > 0 && <>From {money(listed)} of sales. The other {money(pence)} has {why}. </>}
      {pence < 0 && <>{money(-pence)} more was refunded than sold with {why}, so it isn't in this list. </>}
      {back > 0 && <>{money(back)} of goods sold earlier came back, and isn't in this list. </>}
      {still > 0 && <>{money(still)} of refunds was for delivery, part of a price, or didn't say what came back, so it isn't taken off here.</>}
    </p>
  ) : null;
}

/** Departments, each opening into its categories. A department with only one goes straight to the sales. */
function Categories({ d, nothing, linkTo }: { d: SalesPage; nothing: string; linkTo: (see: string) => string }) {
  const groups = DEPARTMENTS.map((dep) => {
    const inside = d.categories.filter((c) => c.code.startsWith(dep.code) && c.sales_pence !== 0);   // minus ones too, so it adds up
    return { ...dep, inside, pence: inside.reduce((n, c) => n + c.sales_pence, 0) };
  }).filter((g) => g.inside.length > 0).sort((a, b) => b.pence - a.pence);
  const most = Math.max(1, ...groups.map((g) => g.pence)), sum = d.categories.reduce((n, c) => n + Math.max(0, c.sales_pence), 0);
  const face = (name: string, pence: number, bar = true) => (
    <>
      <span className="row-main"><span>{name}</span>{bar && <span className="bar" aria-hidden="true"><span style={{ width: `${Math.max(0, pence / most) * 100}%` }} /></span>}</span>
      <span className="row-end"><span className="num">{money(pence)}</span><span className="note">{pence > 0 ? share(pence, sum) : pence < 0 ? "more came back" : "all came back"}</span></span>
    </>
  );
  return (
    <section className="part" aria-labelledby="s-cat">
      <h2 id="s-cat">Categories</h2>
      <Covers d={d} nothing={nothing} pence={d.uncategorised_pence} empty={!groups.length} what="categories" />
      <div className="rows">
        {groups.map((g) => (g.inside.length === 1
          ? <Link key={g.code} to={linkTo(`category:${g.inside[0]!.code}`)}>{face(g.name, g.pence)}</Link>
          : (
            <details key={g.code}>
              <summary>{face(g.name, g.pence)}</summary>
              <div><Link to={linkTo(`category:${g.code}`)}>{face(`All of ${g.name}`, g.pence, false)}</Link>{g.inside.map((c) => <Link key={c.code} to={linkTo(`category:${c.code}`)}>{face(CATEGORIES.find((x) => x.code === c.code)?.name ?? c.code, c.sales_pence, false)}</Link>)}</div>
            </details>
          )))}
      </div>
    </section>
  );
}

const share = (part: number, whole: number): ReactNode => { const p = (part / whole) * 100; return p < 1 ? "under 1%" : `${Math.round(p)}%`; };
