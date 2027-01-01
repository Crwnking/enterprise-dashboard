/**
 * The Sales page: which dates it covers, and what can fairly be said about the figures for them.
 * Everything the page shows lives in its address, so Back works and a link opens the same thing.
 */
import { readWithCopy, type Result } from "./copies";
import { addDays, isLive, londonToday, type ByChannel, type HomeSummary, type ReportChannel } from "./home";
import { source as from } from "./source";

export type Period = "day" | "week" | "month" | "year" | "dates";
export type Against = "before" | "year";
export type Channel = Exclude<ReportChannel, "all">;
export const PARTS: Channel[] = ["shop", "online", "cafe"];

/** The earliest day the pages offer. Set it to the first day your own records cover. */
export const FIRST_DAY = "2021-01-01";

export interface Ask {
  by: Period; from: string; to: string;
  /** `to`, or today while the period is still going */
  last: string;
  against: Against; beforeFrom: string; beforeTo: string;
  channel: ReportChannel;
}

export interface SalesPage {
  from: string; to: string; last_day: string; before_from: string; before_to: string;
  channel: ReportChannel; grain: "day" | "week" | "month";
  /** "15:30" while the last day is still going: the earlier figures stop at that time too */
  until: string | null;
  now: ByChannel; before: ByChannel;
  /** Sales, not refunds. A till sale with something from the cafe in it is one sale in "all", and one in each of its channels. */
  counts: Record<"now" | "before", Record<ReportChannel, number>>;
  /** `sales` is null for days still to come */
  chart: { from: string; to: string; sales: Record<ReportChannel, number> | null; before: Record<ReportChannel, number> }[];
  hours: { hour: number; sales_pence: number; before_pence: number }[];
  categories: { code: string; sales_pence: number; units: number; before_pence: number }[];
  items: { key: string; product_id: string | null; title: string; category: string | null; sales_pence: number; units: number; orders: number;
           profit_pence: number | null; before_pence: number; before_units: number; /** some of its sales aren't linked to it, so there is nothing fair to compare */ split?: boolean }[];
  different_items: number;
  /** everything sold less the items refunded, without delivery */
  lines_pence: number;
  /** the part of `refunds_pence` that says which items came back; the rest is only an amount, so the lists still hold it */
  item_refunds_pence: number;
  /** products that only came back in this time, so they aren't in `items` */
  only_refunded_pence: number;
  /** typed on the till with no product, so not in the best sellers */
  unnamed_pence: number;
  before_unnamed_pence: number;
  uncategorised_pence: number;
  refunds_pence: number;
  on_record: Partial<Record<Channel, { first: string; last: string }>>;
  sync: HomeSummary["sync"];
}
export type SalesResult = Result<SalesPage>;

/** What a figure is made of: ?see=item:… and so on. */
export type See = { kind: "all"; /** one channel's sales, opened while the page shows them all */ channel?: Channel } | { kind: "days"; from: string; to: string } | { kind: "item"; key: string } | { kind: "category"; code: string } | { kind: "hour"; hour: number };

export interface Sale {
  order_id: string; at: string; channel: Channel; refund: boolean; sales_pence: number;
  /** the part that belongs to the product or category asked for; the whole sale otherwise */
  matched_pence: number;
  lines: { title: string; units: number; sales_pence: number; named: boolean; fits: boolean }[];
}
export interface Behind { count: number; refunds: number; total_pence: number; rows: Sale[] }

// ───────── dates ─────────
const DAY = 86_400_000;
const time = (iso: string) => Date.parse(`${iso}T12:00:00Z`);
export const daysBetween = (a: string, b: string) => Math.round((time(b) - time(a)) / DAY);
const realDay = (v: string | null): v is string => !!v && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(time(v)) && new Date(time(v)).toISOString().slice(0, 10) === v;
const monthEnd = (iso: string) => new Date(Date.UTC(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)), 0)).toISOString().slice(0, 10);
/** The first of the month, `n` months away. */
const monthStart = (iso: string, n = 0) => new Date(Date.UTC(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1 + n, 1)).toISOString().slice(0, 10);
/** The same date a year earlier; 29 February becomes the 28th. */
const yearBefore = (iso: string) => `${Number(iso.slice(0, 4)) - 1}${iso.slice(4) === "-02-29" ? "-02-28" : iso.slice(4)}`;
const smaller = (a: string, b: string) => (a < b ? a : b);

/** The whole day, week (Monday to Sunday), month or year that `on` is in. */
function spanOf(by: Exclude<Period, "dates">, on: string): [string, string] {
  if (by === "day") return [on, on];
  if (by === "week") { const from = addDays(on, -((new Date(time(on)).getUTCDay() + 6) % 7)); return [from, addDays(from, 6)]; }
  if (by === "month") return [monthStart(on), monthEnd(on)];
  return [`${on.slice(0, 4)}-01-01`, `${on.slice(0, 4)}-12-31`];
}

const PERIODS: Period[] = ["day", "week", "month", "year", "dates"];
const CHANNELS: ReportChannel[] = ["all", ...PARTS];

/** Reads the address. Anything missing or impossible in it falls back to this month, all channels. */
export function askOf(p: URLSearchParams, today = londonToday()): Ask {
  let by = PERIODS.find((x) => x === p.get("by")) ?? "month";
  const channel = CHANNELS.find((c) => c === p.get("ch")) ?? "all";
  const fits = (d: string | null): d is string => realDay(d) && d >= FIRST_DAY && d <= today;
  const a = p.get("from"), b = p.get("to"), on = p.get("on");
  if (by === "dates" && !(fits(a) && fits(b) && a <= b)) by = "month";
  const [from, to] = by === "dates" ? [a!, b!] : spanOf(by, fits(on) ? on : today);
  const last = smaller(to, today), n = daysBetween(from, last);
  const against: Against = by === "year" ? "year" : p.get("with") === "year" ? "year" : p.get("with") === "before" ? "before" : by === "month" ? "year" : "before";
  let beforeFrom: string, beforeTo: string;
  if (against === "year") [beforeFrom, beforeTo] = by === "week" ? [addDays(from, -364), addDays(last, -364)] : [yearBefore(from), yearBefore(last)];
  else if (by === "month") { beforeFrom = monthStart(from, -1); beforeTo = smaller(addDays(beforeFrom, n), monthEnd(beforeFrom)); }
  else if (by === "dates") [beforeFrom, beforeTo] = [addDays(from, -n - 1), addDays(from, -1)];
  else [beforeFrom, beforeTo] = [addDays(from, -7), addDays(last, -7)];
  // a finished month is set against the whole of the other one, or October would lose its 31st beside November
  if (by === "month" && to < today) beforeTo = monthEnd(beforeFrom);
  return { by, from, to, last, against, beforeFrom, beforeTo, channel };
}

/** The day to ask for to see the time just before or after, or null when there is none. */
export function stepTo(ask: Ask, way: -1 | 1, today = londonToday()): string | null {
  const next = way < 0 ? addDays(ask.from, -1) : addDays(ask.to, 1);
  return ask.by === "dates" || next < FIRST_DAY || next > today ? null : next;
}

export function seeOf(p: URLSearchParams, ask: Ask): See | null {
  const v = p.get("see") ?? "", [kind, ...more] = v.split(":"), rest = more.join(":");
  if (kind === "all") { const channel = PARTS.find((c) => c === rest); return channel && ask.channel === "all" ? { kind, channel } : { kind }; }
  if (kind === "item" && rest) return { kind, key: rest };
  if (kind === "category" && rest) return { kind, code: rest };
  if (kind === "hour" && /^\d{1,2}$/.test(rest) && Number(rest) < 24) return { kind, hour: Number(rest) };
  if (kind === "days") { const [a, b] = more; if (realDay(a ?? null) && realDay(b ?? null) && a! >= ask.from && b! <= ask.last && a! <= b!) return { kind, from: a!, to: b! }; }
  return null;
}

const fmt = (o: Intl.DateTimeFormatOptions) => { const f = new Intl.DateTimeFormat("en-GB", { ...o, timeZone: "UTC" }); return (iso: string) => f.format(new Date(time(iso))); };
const long = fmt({ weekday: "short", day: "numeric", month: "short", year: "numeric" }), full = (d: string) => long(d).replace(",", ""), dayMonthYear = fmt({ day: "numeric", month: "short", year: "numeric" });
const dayMonth = fmt({ day: "numeric", month: "short" }), monthYear = fmt({ month: "long", year: "numeric" });

/** "December 2026", "1 to 25 Dec 2026", "28 Dec 2026 to 3 Jan 2027", "2026". */
export function rangeWords(from: string, to: string): string {
  if (from === to) return full(from);
  if (from.endsWith("-01-01") && to === `${from.slice(0, 4)}-12-31`) return from.slice(0, 4);
  if (from === monthStart(from) && to === monthEnd(from)) return monthYear(from);
  if (from.slice(0, 7) === to.slice(0, 7)) return `${Number(from.slice(8))} to ${dayMonthYear(to)}`;
  return from.slice(0, 4) === to.slice(0, 4) ? `${dayMonth(from)} to ${dayMonthYear(to)}` : `${dayMonthYear(from)} to ${dayMonthYear(to)}`;
}

/** "9am", "12 noon", "11pm". */
export const hourName = (h: number) => (h === 0 ? "12 midnight" : h === 12 ? "12 noon" : h < 12 ? `${h}am` : `${h - 12}pm`);

// ───────── what is known ─────────
const SOURCE = { shop: "till", cafe: "till", online: "website" } as const;

/**
 * The last day whose sales are all in, for one channel. While they arrive by themselves that is the last day shown.
 * A source that was never connected has past sales only, up to its last one. null = nothing was ever brought in.
 */
export function knownTo(d: SalesPage, channel: Channel, at: number): string | null {
  const source = SOURCE[channel];
  if (isLive(d, source, at)) return d.last_day;
  const lasts = PARTS.filter((c) => SOURCE[c] === source).map((c) => d.on_record[c]?.last).filter((x): x is string => !!x).sort();
  const ok = d.sync.find((s) => s.channel === source)?.last_success_at;
  const day = ok ? addDays(londonToday(new Date(ok)), -1) : lasts.at(-1);
  return day ? smaller(day, d.last_day) : null;
}

/** The first day on record of the till or website a channel is on. */
export const startOf = (d: SalesPage, c: Channel): string | undefined => PARTS.filter((x) => SOURCE[x] === SOURCE[c]).map((x) => d.on_record[x]?.first).filter((x): x is string => !!x).sort()[0];

/** Why a channel has no figure for the days shown, or null when it has one. Nothing sold in only some of the days would read as £0 for all of them. */
export function gapOf(d: SalesPage, c: Channel, at: number): "No data yet" | "No records then" | "Not in yet" | null {
  if (d.counts.now[c] > 0 || d.now[c].sales_pence !== 0) return null;
  if (!d.on_record[c]) return "No data yet";
  if (startOf(d, c)! > d.last_day) return "No records then";
  return (knownTo(d, c, at) ?? "") >= d.last_day ? null : "Not in yet";
}

/**
 * Whether an arrow would be fair: all the days shown are in, and the earlier ones are on record. For all channels together,
 * that means each till or website that sold something: if one of them began later, that isn't growth.
 * Channels that share a source can start at different times. The source's own start is what counts.
 * An unfinished day counts as a whole one in an average, which over a month makes a false fall each morning, so then there is none.
 */
export function comparable(d: SalesPage, channel: ReportChannel, at: number): boolean {
  const some = (channel === "all" ? PARTS : [channel]).filter((c) => d.on_record[c]);
  const first = (c: Channel) => (channel === "all" ? startOf(d, c) : d.on_record[c]?.first)!;
  return some.length > 0 && !unfinished(d) && some.every((c) => (knownTo(d, c, at) ?? "") >= d.last_day && (d.before_from >= first(c) || (channel === "all" && !d.counts.now[c])));
}

/** How many days each time has. March is longer than February, so there the arrows compare the average day. */
export const lengths = (d: SalesPage): [number, number] => [daysBetween(d.from, d.last_day) + 1, daysBetween(d.before_from, d.before_to) + 1];
/** Different lengths, and today isn't over. Across a year one part of a day changes nothing worth saying. */
export const unfinished = (d: SalesPage): boolean => { const [n, b] = lengths(d); return !!d.until && n !== b && n < 100; };
/** An earlier amount, as it would be over as many days as the time shown. */
export const fairly = (d: SalesPage, before: number): number => { const [n, b] = lengths(d); return n === b ? before : Math.round((before * n) / b); };

// ───────── reading it ─────────
const keyOf = (a: Ask) => [a.from, a.to, a.beforeFrom, a.beforeTo, a.channel].join();

/** Straight from the source, with no copy kept: for a report, which asks twice. */
export const readSales = (ask: Ask): Promise<SalesPage> => from.sales(ask);

export const loadSales = (ask: Ask): Promise<SalesResult> => readWithCopy("sales", keyOf(ask), () => readSales(ask));

export const PER_PAGE = 50;

/** The next page after `had`. When a sale came in or was refunded meanwhile, everything shown so far is read again, so none is missed or shown twice. */
export async function moreBehind(ask: Ask, see: See, had: Behind | null): Promise<Behind> {
  let got = await from.salesBehind(ask, see, had?.rows.length ?? 0);
  if (!had) return got;
  if (got.count === had.count && got.refunds === had.refunds && got.total_pence === had.total_pence) return { ...got, rows: [...had.rows, ...got.rows] };
  const wanted = had.rows.length + PER_PAGE;
  got = await from.salesBehind(ask, see, 0);
  while (got.rows.length < Math.min(wanted, got.count + got.refunds)) {
    const next = await from.salesBehind(ask, see, got.rows.length);
    if (!next.rows.length) break;
    got = { ...next, rows: [...got.rows, ...next.rows] };
  }
  return got;
}
