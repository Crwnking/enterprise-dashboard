import type { Drop } from "../lib/report";
import { rangeWords } from "../lib/sales";
import { Link } from "react-router-dom";
import { cutShort, isLive, londonToday, notImported, type ByChannel, type ChartDay, type HomeSummary, type ReportChannel } from "../lib/home";
import { ago, change, money, pct, plural, shortDate, shortMoney, type Change } from "../lib/format";
import { useCountUp } from "../lib/useCountUp";
import { Marker } from "./Marker";
import type { WidgetId } from "../lib/prefs";

export interface WidgetProps {
  data: HomeSummary;
  /** When `data` was read. A copy saved offline is judged by then, not by now. */
  at: number;
  channel: ReportChannel;
  motion: boolean;
  /** The chart's days. Home fills in the ones after the day being looked at, which `data` leaves out. */
  days?: ChartDay[];
  onDay?: (day: string) => void;
  /** What Home checks itself. Not known yet: `bestOut` null, `drop` undefined. */
  alerts?: { bestOut: number | null; drop: Drop | null | undefined };
}

export const CHANNEL_LABEL: Record<ReportChannel, string> = {
  all: "All channels", shop: "Shop", online: "Online", cafe: "Cafe",
};

export function Trend({ c }: { c: Change }) {
  return (
    <span className={`trend ${c.trend}`}>
      <span aria-hidden="true">{c.label}</span>
      <span className="sr-only">{c.spoken}</span>
    </span>
  );
}

export function Money({ pence, motion, whole = false, className = "big num" }:
  { pence: number; motion: boolean; whole?: boolean; className?: string }) {
  const shown = useCountUp(pence, motion);
  return <span className={className}>{money(shown, whole)}</span>;
}

/** Shown instead of £0.00 when the sales were never brought in. */
const Waiting = () => <p className="empty">Waiting for the first import.</p>;
const whenImported = (Card: (p: WidgetProps) => React.ReactNode) => (p: WidgetProps) =>
  notImported(p.data, p.channel) ? <Waiting /> : Card(p);

// ───────── Today ─────────
function Today({ data, at, channel, motion }: WidgetProps) {
  const now = data.today[channel], before = data.compare_today[channel];
  const parts = ["shop", "online", "cafe"] as const;
  /** The full width of the bars. One channel can beat the total on a day another gave refunds. */
  const full = Math.max(1, data.today.all.sales_pence, ...parts.map((p) => data.today[p].sales_pence));
  const versus = `${data.compare_until ? `by ${data.compare_until} ` : ""}on ${shortDate(data.compare_day)}`;
  return (
    <>
      <div className="figure">
        <Money pence={now.sales_pence} motion={motion} className="hero num" />
        {!cutShort(data, channel, at) && <Trend c={change(now.sales_pence, before.sales_pence, `the figure ${versus}`)} />}
      </div>
      <p className="note">
        From {plural(now.orders, "sale")}. It was {money(before.sales_pence)} {versus}.
      </p>
      {channel === "all" && (
        <div className="split" aria-label="Sales by channel">
          {parts.map((p) => (
            <div className="split-row" key={p}>
              <span>{CHANNEL_LABEL[p]}</span>
              {notImported(data, p) ? <span className="muted">No data yet</span> : (
                <span className="split-end">
                  {!cutShort(data, p, at) && <Trend c={change(data.today[p].sales_pence, data.compare_today[p].sales_pence, `the figure ${versus}`)} />}
                  <span className="num">{money(data.today[p].sales_pence)}</span>
                </span>
              )}
              <span className="bar" aria-hidden="true">
                {data.today[p].sales_pence > 0 && <span style={{ width: `${(data.today[p].sales_pence / full) * 100}%` }} />}
              </span>
            </div>
          ))}
        </div>
      )}
    </>
  );
}

// ───────── This week, with the chart ─────────
const NAMES = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/** The top of the chart: the next round number of pounds, so half of it is round too. */
export function roundUp(pence: number): number {
  const step = 10 ** Math.floor(Math.log10(Math.max(1000, pence)));
  return [1, 2, 3, 4, 5, 6, 8, 10].map((n) => n * step).find((n) => n >= pence)!;
}

/**
 * Two bars a day: solid for this week, outlined for the week before, so it reads without colour and in print.
 * Each day is a button that shows that day on the whole page. Its name reads out both figures.
 * A week whose figures are still on their way has its days but no bars, and no scale to read them against.
 */
export function WeekChart({ days, channel, picked, onDay }: {
  days: ChartDay[]; channel: ReportChannel; picked: string; onDay?: (day: string) => void;
}) {
  const today = londonToday();
  const now = days.map((d) => (d.sales ? d.sales[channel] : null));
  const prev = days.map((d) => (d.previous ? d.previous[channel] : null));
  const all = [...now, ...prev].map((v) => v ?? 0), least = Math.min(0, ...all);
  const top = roundUp(Math.max(0, ...all)), bottom = least < 0 ? roundUp(-least) : 0;
  /** The share of the height that is under £0. None, unless a day gave back more than it took. */
  const under = bottom / (top + bottom);
  /** The lines, with an amount where there is room for one. */
  const lines: [number, boolean][] = [[top, true], [top / 2, under < 0.65], [0, true], ...(bottom ? [[-bottom, under > 0.12] as [number, boolean]] : [])];
  const coming = prev.every((v) => v === null);
  const tall = (v: number | null, full: number) => (v && v / full > 0 ? { ["--v" as string]: `${(v / full) * 100}%` } : { visibility: "hidden" as const });
  return (
    <figure className="chart">
      <figcaption className="key">
        <span><i className="is-now" />{days.some((d) => d.day === today) ? "This week" : "That week"}</span>
        <span><i className="is-was" />The week before</span>
      </figcaption>
      <div className="plot" style={{ ["--under" as string]: under }}>
        <div className="lines" aria-hidden="true">
          {lines.map(([v, room]) => <span key={v} style={{ bottom: `${((v + bottom) / (top + bottom)) * 100}%` }}>{!coming && room && <b>{shortMoney(v)}</b>}</span>)}
        </div>
        <div className="days" role="group" aria-label="Sales each day. Press a day to see it.">
          {days.map((d, i) => {
            const words = coming ? "loading" : now[i] !== null ? money(now[i]!) : d.day > today ? "still to come" : "not loaded";
            // By place in the week, not by date, so another week's bars change height instead of being new ones.
            return (
              <button key={i} type="button" className="day" style={{ ["--i" as string]: i }} aria-pressed={d.day === picked} disabled={d.day > today || !onDay}
                      onClick={() => onDay?.(d.day)} aria-label={`${shortDate(d.day)}: ${words}${prev[i] === null ? "" : `, the week before ${money(prev[i]!)}`}`}>
                <span className="bars" aria-hidden="true"><i className="is-was" style={tall(prev[i]!, top)} /><i className="is-now" style={tall(now[i]!, top)} /></span>
                {bottom > 0 && <span className="bars below" aria-hidden="true"><i className="is-was" style={tall(prev[i]!, -bottom)} /><i className="is-now" style={tall(now[i]!, -bottom)} /></span>}
                <span className="day-name" aria-hidden="true">{NAMES[i]![0]}<span>{NAMES[i]!.slice(1)}</span></span>
                <span className="tip" aria-hidden="true">
                  <b>{shortDate(d.day)}</b>
                  <span><i className="is-now" />{words}</span>
                  {prev[i] !== null && <span><i className="is-was" />{money(prev[i]!)}</span>}
                </span>
              </button>
            );
          })}
        </div>
        <Marker on='.day[aria-pressed="true"] .day-name' />
      </div>
    </figure>
  );
}

function Week({ data, at, channel, motion, days, onDay }: WidgetProps) {
  const cur = data.week.current[channel], prev = data.week.previous[channel];
  return (
    <>
      <div className="sum" data-part="sum">
        <div className="figure">
          <Money pence={cur.sales_pence} motion={motion} />
          {!cutShort(data, channel, at) && <Trend c={change(cur.sales_pence, prev.sales_pence, "the same days last week")} />}
        </div>
        <p className="note">{money(prev.sales_pence)} {data.compare_until ? "by the same time last week" : "over the same days last week"}</p>
      </div>
      <WeekChart key="chart" days={days ?? data.week_days} channel={channel} picked={data.day} onDay={onDay} />
    </>
  );
}

/**
 * The same part while another day loads: loading blocks for that day's figures, and the same chart. The key and the
 * fragment match Week's, so React keeps the very same buttons and neither a finger nor the keyboard loses its place.
 */
export const weekLoading = (p: Parameters<typeof WeekChart>[0], tall?: number) => (
  <>
    <div className="sum" style={{ minHeight: tall }}>
      <div className="skeleton" style={{ height: 32, width: "60%" }} />
      <div className="skeleton" />
    </div>
    <WeekChart key="chart" {...p} />
  </>
);

// ───────── Profit ─────────
/** Profit is only comparable when nearly all costs are known both times; otherwise new costs look like growth. */
function comparable(a: ByChannel[ReportChannel], b: ByChannel[ReportChannel]): boolean {
  const x = Number(a.cost_coverage), y = Number(b.cost_coverage);
  return Math.min(x, y) >= 0.9 && Math.abs(x - y) <= 0.05;
}

function profitBlock(t: ByChannel[ReportChannel], prev: ByChannel[ReportChannel], motion: boolean, versus: string, { whole = false, short = false } = {}) {
  if (t.profit_pence === null) {
    return (
      <>
        <p className="wanting">Needs costs</p>
        <p className="note">
          Profit shows once costs are entered for what's sold. Book in deliveries with their cost on the Purchasing
          screen.
        </p>
      </>
    );
  }
  return (
    <>
      <div className="figure">
        <Money pence={t.profit_pence} motion={motion} whole={whole} />
        {!short && prev.profit_pence !== null && comparable(t, prev) &&
          <Trend c={change(t.profit_pence, prev.profit_pence, versus)} />}
      </div>
      {!comparable(t, prev) && (
        <p className="note">No change shown yet: it needs costs for nearly everything sold both times.</p>
      )}
      {Number(t.cost_coverage) < 0.995 && (
        <p className="note">From the {pct(t.cost_coverage)} of sales with a known cost.</p>
      )}
    </>
  );
}

function Profit({ data, at, channel, motion }: WidgetProps) {
  return (
    <>
      {profitBlock(data.week.current[channel], data.week.previous[channel], motion, "the same days last week", { short: cutShort(data, channel, at) })}
      <p className="note">
        {data.day === londonToday() ? "This week" : `Week to ${shortDate(data.day)}`}, ex VAT, after discounts. Before refunds and card fees.
      </p>
    </>
  );
}

// ───────── Stock and reorder ─────────
/** One line that opens its own list. A mark in front only when there is something wrong. */
function Line({ to, text, n, mark }: { to: string; text: string; /** left out = the words say it all */ n?: number; mark?: "bad" | "warn" }) {
  return (
    <li>
      <Link to={to}>
        <span className="line-text">{mark && n !== 0 && <i className={`mark ${mark}`} aria-hidden="true" />}{text}</span>
        {n !== undefined && <span className="num">{n.toLocaleString("en-GB")}</span>}
      </Link>
    </li>
  );
}

function Stock({ data }: WidgetProps) {
  const s = data.stock;
  if (!s.tracked) return <p className="empty">No products imported yet.</p>;
  const needy = s.out + s.low;
  return (
    <>
      <p className="note"><strong className="num">{needy.toLocaleString("en-GB")}</strong> {needy === 1 ? "item needs" : "items need"} attention, of {s.tracked.toLocaleString("en-GB")} tracked</p>
      <ul className="list">
        <Line to="/stock?show=out" text="Out of stock" n={s.out} mark="bad" />
        <Line to="/stock?show=low" text="Low" n={s.low} mark="warn" />
        {s.not_counted > 0 && <Line to="/stock?show=not_counted" text="No stock number" n={s.not_counted} />}
      </ul>
    </>
  );
}

function Reorder({ data }: WidgetProps) {
  if (!data.stock.tracked) return <p className="empty">No products imported yet.</p>;
  return (
    <>
      <p className="note">Low or out of stock, and sold in the last 8 weeks.</p>
      <ul className="list"><Line to="/stock?show=reorder" text="To order" n={data.stock.reorder} /></ul>
    </>
  );
}

// ───────── Sync ─────────
/** Errors come in developers' words. The usual ones are put plainly, and any other is kept short. */
const KNOWN: [RegExp, string][] = [
  [/access denied|permission/i, "It hasn't given permission for this yet"],
  [/^database /i, "The dashboard's own database had a problem"],
  [/refused the sign-in|(?:answered|said) 40[13]/i, "The sign-in was refused"],
  [/not answering|(?:answered|said) 5\d\d|tim(?:e|ed) ?out|(?:request|fetch) failed|connection (?:closed|reset)/i, "Not answering at the moment"],
];
export const plainError = (e: string | null | undefined) =>
  !e ? "unknown error" : KNOWN.find(([words]) => words.test(e))?.[1] ?? e.slice(0, 120).replace(/\.$/, "");

function Sync({ data, at }: WidgetProps) {
  const rows = (["website", "till"] as const).map((ch) => {
    const h = data.sync.find((s) => s.channel === ch);
    const mark = !h?.last_success_at ? null : h.consecutive_failures > 0 || !isLive(data, ch, at) ? "bad" : h.last_error ? "warn" : null;
    const text = !h?.last_success_at
      ? h?.last_error ? plainError(h.last_error) : "New sales not connected yet"
      : h.consecutive_failures > 0
        ? `Failing: ${plainError(h.last_error)}`
        : `Synced ${ago(h.last_success_at)}${h.last_error ? ", some records couldn't be read" : ""}`;
    return { ch, mark, text };
  });
  return (
    <>
      <ul className="list">
        {rows.map((r) => (
          <li key={r.ch}>
            <span className="line-text">{r.mark && <i className={`mark ${r.mark}`} aria-hidden="true" />}{r.ch === "website" ? "Website" : "Till"}</span>
            <span className="muted small">{r.text}</span>
          </li>
        ))}
      </ul>
      <p className="note">{data.last_order_at ? `Last sale received ${ago(data.last_order_at)}.` : "No sales received yet."}</p>
    </>
  );
}

// ───────── Year so far ─────────
function Year({ data, at, channel, motion }: WidgetProps) {
  const cur = data.year.current[channel], prev = data.year.previous[channel], short = cutShort(data, channel, at);
  const lastYear = Number(data.year.from.slice(0, 4)) - 1;
  return (
    <>
      <div className="pair">
        <div>
          <h3>Sales</h3>
          <div className="figure">
            <Money pence={cur.sales_pence} motion={motion} whole />
            {!short && <Trend c={change(cur.sales_pence, prev.sales_pence, `the same dates in ${lastYear}`)} />}
          </div>
        </div>
        <div>
          <h3>Profit</h3>
          {profitBlock(cur, prev, motion, `the same dates in ${lastYear}`, { whole: true, short })}
        </div>
      </div>
      <p className="note">
        1 Jan to {shortDate(data.year.to)}, against the same dates in {lastYear} ({money(prev.sales_pence, true)}).
        Profit is ex VAT, before refunds and card fees.
      </p>
    </>
  );
}

// ───────── Things to do ─────────
function Todo({ data, alerts }: WidgetProps) {
  const t = data.todo, drop = alerts?.drop;
  const waiting = alerts ? [alerts.bestOut === null && "Best sellers haven't been checked yet.", drop === undefined && "Last week's sales haven't been checked yet."].filter(Boolean).join(" ") : "";
  const unsure = waiting && <p className="note small">{waiting}</p>;
  const items: { n: number; text: string; to: string; mark?: "bad" }[] = [
    { n: alerts?.bestOut ?? 0, text: "best sellers out of stock", to: "/stock?show=best", mark: "bad" as const },
    { n: t.pending_changes, text: "changes waiting for your yes", to: "/sync" },
    { n: t.stock_clashes, text: "stock numbers that don't match", to: "/stock" },
    { n: t.vat_unknown, text: "products with no VAT rate", to: "/products?show=novat" },
    { n: t.uncategorised, text: "products need a category", to: "/products?show=category" },
    { n: t.barcode_clashes, text: "barcodes on two items", to: "/sync" },
  ].filter((i) => i.n > 0);
  if (!items.length && !drop) return unsure || (
    <p className="empty">{data.stock.tracked ? "All clear. Nothing needs you right now." : "Nothing to check until products are imported."}</p>
  );
  return (
    <>
    <ul className="list">
      {drop && <Line to={`/reports?week=${drop.week.from}`} mark="warn" text={`${rangeWords(drop.week.from, drop.week.to)} took ${money(drop.took)}, less than half the usual ${money(drop.usual)}`} />}
      {items.map((i) => <Line key={i.text} to={i.to} text={i.text[0]!.toUpperCase() + i.text.slice(1)} n={i.n} mark={i.mark} />)}
    </ul>
    {unsure}
    </>
  );
}

// ───────── Top items this week ─────────
function Top({ data }: WidgetProps) {
  if (notImported(data, "all")) return <Waiting />;
  if (!data.top_items.length) return <p className="empty">No sales with a product recorded yet this week.</p>;
  return (
    <>
    <ol className="list ranked">
      {data.top_items.map((t) => (
        <li key={t.title}>
          <span className="line-text"><span>{t.title}</span><span className="muted small">{t.units.toLocaleString("en-GB")} sold</span></span>
          <span className="num">{money(t.sales_pence)}</span>
        </li>
      ))}
    </ol>
    <p className="note small">Products only. Amounts typed on the till aren't listed.</p>
    </>
  );
}

/** `lead` is the main panel, `side` the jobs beside it, `rest` the figures under it. People can reorder inside each. */
export const WIDGET_DEFS: Record<WidgetId, {
  title: string; area: "lead" | "side" | "rest"; byChannel?: boolean; render: (p: WidgetProps) => React.ReactNode;
}> = {
  today:   { title: "Today's sales", area: "lead", byChannel: true, render: whenImported(Today) },
  week:    { title: "This week", area: "lead", byChannel: true, render: whenImported(Week) },
  todo:    { title: "Things to do", area: "side", render: Todo },
  stock:   { title: "Stock", area: "side", render: Stock },
  reorder: { title: "Items to order", area: "side", render: Reorder },
  sync:    { title: "Sync status", area: "side", render: Sync },
  profit:  { title: "Gross profit", area: "rest", byChannel: true, render: whenImported(Profit) },
  year:    { title: "Year so far", area: "rest", byChannel: true, render: whenImported(Year) },
  top:     { title: "Top items this week", area: "rest", render: Top },
};
