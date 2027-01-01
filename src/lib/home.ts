/** Home: the shape of its figures, and what can fairly be said about them. */
import { readWithCopy, type Result } from "./copies";
import { source } from "./source";

export type ReportChannel = "all" | "shop" | "online" | "cafe";

export interface ChannelTotals {
  sales_pence: number;
  orders: number;
  net_pence: number;
  /** null = no cost known yet for anything sold in the period */
  profit_pence: number | null;
  /** share of item sales whose cost and VAT are known, 0 to 1; null when nothing sold */
  cost_coverage: number | string | null;
}
export type ByChannel = Record<ReportChannel, ChannelTotals>;

export interface SyncHealth {
  channel: "till" | "website";
  last_success_at: string | null;
  last_failure_at: string | null;
  last_error: string | null;
  consecutive_failures: number;
}

export type WeekDay = HomeSummary["week_days"][number];
/** A day on the chart. `previous` is null too while its week is still loading. */
export type ChartDay = Omit<WeekDay, "previous"> & { previous: WeekDay["previous"] | null };

export interface HomeSummary {
  day: string;
  compare_day: string;
  /** "15:30" while the day is still going: earlier figures stop at that time. null = whole days. */
  compare_until: string | null;
  today: ByChannel;
  compare_today: ByChannel;
  week: { from: string; to: string; current: ByChannel; previous: ByChannel };
  /** Monday to Sunday; `sales` is null for days still to come */
  week_days: { day: string; sales: Record<ReportChannel, number> | null; previous: Record<ReportChannel, number> }[];
  year: { from: string; to: string; current: ByChannel; previous: ByChannel };
  /** not_counted: no stock figure yet, so neither in nor out */
  stock: { tracked: number; not_counted: number; out: number; low: number; reorder: number };
  top_items: { title: string; units: number; sales_pence: number }[];
  sync: SyncHealth[];
  last_order_at: string | null;
  todo: {
    uncategorised: number; pending_changes: number; stock_clashes: number;
    barcode_clashes: number; vat_unknown: number;
  };
}

const PARTS = ["shop", "online", "cafe"] as const;
const SOURCE = { shop: "till", online: "website", cafe: "till" } as const;

/** True when this channel's sales were never brought in: its zeros mean "not known", not "sold nothing". */
export function notImported(d: HomeSummary, channel: ReportChannel): boolean {
  if (channel === "all") return PARTS.every((c) => notImported(d, c));
  const synced = d.sync.some((s) => s.channel === SOURCE[channel] && s.last_success_at);
  return !synced && !d.year.current[channel].orders && !d.year.previous[channel].orders;
}

/**
 * True when new sales are arriving: a source is expected to check every few minutes, so 30 without a success means they aren't.
 * `at` = when this was read, here and below. It has no default on purpose: judged by the time now, a phone that was
 * offline for an hour would say that sales had stopped.
 */
export function isLive(d: Pick<HomeSummary, "sync">, source: SyncHealth["channel"], at: number): boolean {
  const ok = d.sync.find((s) => s.channel === source)?.last_success_at;
  return !!ok && at - new Date(ok).getTime() < 30 * 60_000;
}

/**
 * True when a channel's sales stopped arriving before the day shown was over, so an arrow against another week would
 * compare part of a day with a whole one. The same goes for the week, and for the year in January. A source that
 * was never connected has past sales only, in whole days, so there only a day without a single sale may be one it
 * didn't reach.
 */
export function cutShort(d: HomeSummary, channel: ReportChannel, at: number): boolean {
  if (channel === "all") return PARTS.some((c) => !notImported(d, c) && cutShort(d, c, at));
  const source = SOURCE[channel];
  if (isLive(d, source, at)) return false;
  const ok = d.sync.find((s) => s.channel === source)?.last_success_at;
  return ok ? londonToday(new Date(ok)) <= d.day : PARTS.every((c) => SOURCE[c] !== source || !d.today[c].orders);
}

/** What is missing from the figures, in words, or null when both are in. */
export function missingSales(d: HomeSummary, at: number): string | null {
  if (notImported(d, "all")) return "No sales have been imported yet. Figures appear here once the website and the till are connected.";
  // One of them missing altogether must not hide that some of the other's records couldn't be read.
  return [missingShop(d, at), unread(d.sync)].filter(Boolean).join(" ") || null;
}

/** Said when one of them answered but some of what it sent couldn't be read. */
export function unread(sync: SyncHealth[]): string | null {
  const partly = sync.filter((s) => s.consecutive_failures === 0 && s.last_error).map((s) => s.channel);
  return partly.length ? `Some ${partly.join(" and ")} orders or products couldn't be read, so these figures may be short. Sync lists them.` : null;
}

function missingShop(d: HomeSummary, at: number): string | null {
  if (notImported(d, "online")) return "The website isn't connected yet, so online sales are missing from these figures.";
  if (notImported(d, "shop") && notImported(d, "cafe"))
    return "The till isn't connected yet, so shop and cafe sales are missing from these figures.";
  const late = (["website", "till"] as const).filter((s) => !isLive(d, s, at));
  if (late.length === 2) return "New sales from the website and the till aren't coming in at the moment, so the latest ones are missing from these figures.";
  if (late[0] === "website") return "New website orders aren't coming in at the moment, so the latest online sales are missing from these figures.";
  if (late[0]) return "New till sales aren't coming in at the moment, so the latest shop and cafe sales are missing from these figures.";
  return null;
}

export type HomeResult = Result<HomeSummary>;

export function londonToday(now = new Date()): string {
  // en-CA formats as YYYY-MM-DD
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London" }).format(now);
}

/** `day` left out means today. Only today is kept for offline, so another day never shows today's numbers. */
export const loadHome = (day?: string): Promise<HomeResult> => readWithCopy(day ? null : "home", "", () => source.home(day));

export function addDays(iso: string, n: number): string {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
