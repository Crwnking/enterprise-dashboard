/** Money and change formatting. Money is integer pence everywhere. */

const gbp = new Intl.NumberFormat("en-GB", { style: "currency", currency: "GBP" });
const gbpWhole = new Intl.NumberFormat("en-GB", { style: "currency", currency: "GBP", maximumFractionDigits: 0 });
const gbpShort = new Intl.NumberFormat("en-GB", { style: "currency", currency: "GBP", notation: "compact", maximumFractionDigits: 1 });

/** £1,234.56, or £1,235 when `whole` (big totals read better without pennies). */
export function money(pence: number, whole = false): string {
  return (whole ? gbpWhole : gbp).format(pence / 100 + 0);          // + 0 turns -0, which prints as -£0.00, into 0
}

/** £400, £2.5k, £20k. For the side of a chart, where there is no room for more. */
export const shortMoney = (pence: number) => gbpShort.format(pence / 100);

export type Trend = "up" | "down" | "flat" | "none";

export interface Change {
  trend: Trend;
  /** "▲ 12%", "▼ 3%", "No change", "New" when last time was zero, or "Up"/"Down" from below zero */
  label: string;
  /** For screen readers: "up 12% on last week" */
  spoken: string;
}

/** Compare now with before. Within ±0.5% counts as no change. A percentage of zero or of a loss means nothing. */
export function change(now: number, before: number, versus: string): Change {
  if (before === 0 && now === 0) return { trend: "none", label: "None either time", spoken: `no sales, same as ${versus}` };
  if (now === before) return { trend: "flat", label: "● No change", spoken: `no change on ${versus}` };
  if (before === 0 && now > 0) return { trend: "up", label: "▲ New", spoken: `up from nothing ${versus}` };
  if (before <= 0) return now > before
    ? { trend: "up", label: "▲ Up", spoken: `up on ${versus}` }
    : { trend: "down", label: "▼ Down", spoken: `down on ${versus}` };
  if (now < 0) return { trend: "down", label: "▼ Below £0", spoken: `below zero, down on ${versus}` };
  const pct = ((now - before) / Math.abs(before)) * 100;
  if (Math.abs(pct) < 0.5) return { trend: "flat", label: "● No change", spoken: `no change on ${versus}` };
  const size = Math.abs(pct);
  // Against a day that took almost nothing, the exact percentage is a long number that says no more than "over 999".
  // And "down 100%" would say nothing was sold.
  const rounded = size >= 1000 ? "over 999" : pct < 0 && size < 100 && size >= 99.5 ? "over 99" : size >= 10 ? Math.round(size) : Math.round(size * 10) / 10;
  return pct > 0
    ? { trend: "up", label: `▲ ${rounded}%`, spoken: `up ${rounded}% on ${versus}` }
    : { trend: "down", label: `▼ ${rounded}%`, spoken: `down ${rounded}% on ${versus}` };
}

/** "4 minutes ago", "2 hours ago", "yesterday". */
export function ago(iso: string | null, now = Date.now()): string {
  if (!iso) return "never";
  const mins = Math.round((now - new Date(iso).getTime()) / 60_000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins} minute${mins === 1 ? "" : "s"} ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours} hour${hours === 1 ? "" : "s"} ago`;
  const days = Math.round(hours / 24);
  return days === 1 ? "yesterday" : `${days} days ago`;
}

/** "1 item", "2,345 items" */
export const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString("en-GB")} ${n === 1 ? one : many}`;

/** On the button under a list: "Show 20 more of 45", and "Show 2 more" for the last ones. */
export const showMore = (step: number, left: number) => (left <= step ? `Show ${left} more` : `Show ${step} more of ${left.toLocaleString("en-GB")}`);

/** "Mon 21 Dec" */
export function shortDate(iso: string): string {
  return new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" })
    .format(new Date(`${iso}T12:00:00Z`));
}

export function pct(value: number | string | null): string {
  if (value === null) return "";
  return `${Math.round(Number(value) * 100)}%`;
}
