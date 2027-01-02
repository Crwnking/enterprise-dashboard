/**
 * Weekly and monthly reports. Every figure comes from the same place as Sales, Stock and Purchasing.
 * A report is a list of sections, and the page, the paper and the spreadsheet are all made from that one list, so they can't disagree.
 */
import { CATEGORIES } from "./taxonomy";
import type { Product } from "./catalogue";
import { change, money, plural } from "./format";
import { addDays, londonToday, type ReportChannel } from "./home";
import { loadPurchasing, nameOf, toOrder, type Purchasing } from "./purchasing";
import { askOf, comparable, daysBetween, fairly, FIRST_DAY, gapOf, knownTo, lengths, PARTS, rangeWords, readSales, startOf, type SalesPage } from "./sales";
import { SHOP_NAME } from "./shop";
import type { Cell, Sheet } from "./xlsx";

export interface Span { by: "week" | "month"; from: string; to: string }
export interface Report { span: Span; before: SalesPage; year: SalesPage; /** null = couldn't be read */ buying: Purchasing | null; at: string }
export interface Section { title: string; /** the first is text, the rest line up as figures */ columns: string[]; rows: Cell[][]; note?: string; /** the last row is the total */ total?: boolean }

const NAME: Record<ReportChannel, string> = { all: "All channels", shop: "Shop", online: "Online", cafe: "Cafe" };
const smaller = (a: string, b: string) => (a < b ? a : b), larger = (a: string, b: string) => (a > b ? a : b);

const spanAt = (by: Span["by"], on: string): Span => { const a = askOf(new URLSearchParams({ by, on }), larger(on, londonToday())); return { by, from: a.from, to: a.to }; };
/** Finished weeks or months, newest first. */
export function finished(by: Span["by"], n: number, today = londonToday()): Span[] {
  const out: Span[] = [];
  let on = today;
  for (let s = spanAt(by, on); out.length < n && on >= FIRST_DAY && s.from >= FIRST_DAY; on = addDays(s.from, -1), s = spanAt(by, on)) if (s.to < today) out.push(s);
  return out;
}
/** The one in the address, or null when it isn't a finished week or month. */
export function spanOf(p: URLSearchParams, today = londonToday()): Span | null {
  for (const by of ["week", "month"] as const) {
    const on = p.get(by);
    if (!on || !/^\d{4}-\d{2}-\d{2}$/.test(on) || Number.isNaN(Date.parse(on)) || on > today || on < FIRST_DAY) continue;
    const s = spanAt(by, on);
    return s.to < today ? s : null;
  }
  return null;
}
export const spanName = (s: Span) => (s.by === "month" ? rangeWords(s.from, s.to) : `Week of ${rangeWords(s.from, s.to)}`);

export async function loadReport(span: Span): Promise<Report> {
  const ask = (against: "before" | "year") => readSales(askOf(new URLSearchParams({ by: span.by, on: span.from, with: against })));
  const [before, year, buying] = await Promise.all([ask("before"), ask("year"), loadPurchasing(5000).then((r) => (r.source === "cached" ? null : r.data), () => null)]);
  return { span, before, year, buying, at: new Date().toISOString() };
}

const time = (r: Report) => new Date(r.at).getTime();
const versus = (r: Report) => `the ${r.span.by} before`;
/** Channels whose sales aren't all in for this time. */
const missing = (r: Report) => PARTS.filter((c) => r.before.on_record[c] && gapOf(r.before, c, time(r)) !== "No records then" && (knownTo(r.before, c, time(r)) ?? "") < r.span.to);

export function headline(r: Report): string {
  const d = r.before, all = d.now.all, late = missing(r);
  if (!PARTS.some((c) => d.on_record[c])) return "No sales have been brought in yet.";
  const sold = d.counts.now.all ? `${money(all.sales_pence)} from ${plural(d.counts.now.all, "sale")}` : late.length ? "No sales are in yet" : "Nothing sold";
  if (late.length) return `${sold}. ${late.map((c) => NAME[c]).join(" and ")} sales aren't all in yet, so there is nothing fair to compare.`;
  if (!d.counts.now.all && all.sales_pence < 0) return `Nothing sold, and ${money(-all.sales_pence)} was refunded.`;
  if (!comparable(d, "all", time(r))) return `${sold}.`;
  if (!d.counts.now.all && !d.counts.before.all && !d.before.all.sales_pence) return `Nothing sold in this ${r.span.by} or the one before.`;
  const c = change(all.sales_pence, fairly(d, d.before.all.sales_pence), versus(r)).spoken;
  return `${sold}, ${c}${unequal(d) ? ", counting an average day" : ""}.`;
}
const unequal = (d: SalesPage) => { const [a, b] = lengths(d); return a !== b; };

/** Before, and the change on it, or blanks when that wouldn't be fair. */
function against(d: SalesPage, c: ReportChannel, r: Report, words: string): [Cell, Cell] {
  if (!comparable(d, c, time(r))) return [d.counts.before[c] ? { pence: d.before[c].sales_pence } : "", ""];
  return [{ pence: d.before[c].sales_pence }, change(d.now[c].sales_pence, fairly(d, d.before[c].sales_pence), words).label.replace(/^● /, "")];
}

/** `products`: null when today's list couldn't be read, undefined while it is being read. */
export function sections(r: Report, products: Product[] | null | undefined, newest: boolean): Section[] {
  const d = r.before, at = time(r), shown = PARTS.filter((c) => d.on_record[c]), out: Section[] = [];
  if (!shown.length) return out;
  const gaps = new Map(shown.map((c) => [c, gapOf(d, c, at)])), late = missing(r), all = late.length ? "All that is in" : "All";
  /** Each late channel with its own last day. */
  const lateWords = [...late.reduce((m, c) => { const to = knownTo(d, c, at) ?? addDays(d.from, -1); return m.set(to, [...(m.get(to) ?? []), NAME[c]]); }, new Map<string, string[]>())]
    .map(([to, names]) => `${names.join(" and ")}: sales after ${rangeWords(to, to)} aren't in yet.`);

  const perDay = (x: SalesPage) => (unequal(x) ? ", per day" : "");
  out.push({
    title: "Sales by channel", columns: ["Channel", "Sales", `On the ${r.span.by} before${perDay(d)}`, `On a year ago${perDay(r.year)}`, `The ${r.span.by} before`, "A year ago", "How many sales"], total: true,
    rows: [...shown, "all" as const].map((c): Cell[] => {
      const gap = c === "all" ? (late.length && !d.counts.now.all && !d.now.all.sales_pence ? "Not in yet" : null) : gaps.get(c), [was, moved] = against(d, c, r, versus(r)), [year, movedYear] = against(r.year, c, r, "a year ago");
      return [c === "all" && late.length ? all : NAME[c], gap ?? { pence: d.now[c].sales_pence }, moved, movedYear, was, year, gap ? "" : d.counts.now[c]];
    }),
    note: [...lateWords, "Sales are less refunds.", unequal(d) && comparable(d, "all", at) && "The changes compare an average day, because the months have different lengths."].filter(Boolean).join(" "),
  });

  // days of the week, or weeks (Monday to Sunday) inside the month
  const slots = new Map<string, { from: string; to: string; of: Record<ReportChannel, number> }>();
  for (const b of d.chart) {
    if (!b.sales) continue;
    const from = r.span.by === "week" ? b.from : larger(spanAt("week", b.from).from, r.span.from), had = slots.get(from) ?? { from, to: r.span.by === "week" ? b.to : smaller(addDays(spanAt("week", b.from).from, 6), r.span.to), of: { all: 0, shop: 0, online: 0, cafe: 0 } };
    for (const c of [...PARTS, "all"] as const) had.of[c] += b.sales[c];
    slots.set(from, had);
  }
  type Slot = { from: string; to: string; of: Record<ReportChannel, number> };
  // £0.00 only where it is known that nothing was sold
  const known = (c: (typeof PARTS)[number], s: Slot): Cell => (s.of[c] ? { pence: s.of[c] } : startOf(d, c)! > s.to ? "No records then" : (knownTo(d, c, at) ?? "") < s.to ? "Not in yet" : { pence: 0 });
  const together = (s: Slot): Cell => { const each = shown.map((c) => known(c, s)); return s.of.all ? { pence: s.of.all } : each.includes("Not in yet") ? "Not in yet" : each.every((x) => x === "No records then") ? "No records then" : { pence: 0 }; };
  out.push({
    title: r.span.by === "week" ? "Day by day" : "Week by week", columns: [r.span.by === "week" ? "Day" : "Days", all, ...shown.map((c) => NAME[c])],
    rows: [...slots.values()].map((s) => [s.from === s.to ? { day: s.from } : rangeWords(s.from, s.to).replace(/ \d{4}$/, ""), together(s), ...shown.map((c) => known(c, s))]),
  });

  const some = d.items.some((i) => i.profit_pence !== null), top = [...d.items].sort((a, b) => b.sales_pence - a.sales_pence).slice(0, 10);
  out.push({
    title: "Best sellers", columns: ["Product", "Items", "Sales", ...(some ? ["Profit"] : [])],
    rows: top.map((i) => [i.title, i.units, { pence: i.sales_pence }, ...(some ? [i.profit_pence === null ? "Not known" : { pence: i.profit_pence }] : [])]),
    note: [d.unnamed_pence > 0 && `${money(d.unnamed_pence)} was typed on the till without a product, so it isn't in this list.`, d.different_items > top.length && `${plural(d.different_items, "different product")} sold.`].filter(Boolean).join(" ") || undefined,
  });
  const names = new Map(CATEGORIES.map((c) => [c.code as string, c.name as string]));
  out.push({
    title: "Categories", columns: ["Category", "Items", "Sales"],
    rows: d.categories.filter((c) => c.units || c.sales_pence).sort((a, b) => b.sales_pence - a.sales_pence).map((c) => [names.get(c.code) ?? "Other", c.units, { pence: c.sales_pence }]),
    note: d.uncategorised_pence > 0 ? `${money(d.uncategorised_pence)} has no category, mostly amounts typed on the till.` : undefined,
  });
  const profit = d.now.all.profit_pence, share = Number(d.now.all.cost_coverage ?? 0), sure = profit !== null && share >= 0.995;
  out.push({
    title: "Refunds and profit", columns: ["", "Amount"], rows: [["Refunds", { pence: d.refunds_pence }], ["Profit", sure ? { pence: profit } : "Not known"]],
    note: sure ? "Profit is before refunds, card fees, postage and other costs." : !d.now.all.sales_pence ? undefined : `To see profit, put in what the products cost: book in their invoices under Purchasing. ${Math.floor(share * 100)}% of these sales have a cost so far.`,
  });

  const came = r.buying?.deliveries.filter((x) => !x.undone_at && x.day >= r.span.from && x.day <= r.span.to).sort((a, b) => a.day.localeCompare(b.day));
  if (came?.length) {
    const paid = (x: (typeof came)[number]) => x.lines.reduce((n, l) => n + l.packs * l.pack_pence, 0), mixed = came.some((x) => x.includes_vat) && came.some((x) => !x.includes_vat);
    out.push({
      title: "Deliveries that came", columns: ["Day", "Supplier", "Invoice", "Items", "Paid", "VAT"],
      rows: came.map((x) => [{ day: x.day }, x.supplier, x.reference ?? "", x.lines.reduce((n, l) => n + l.packs * l.pack_size, 0), { pence: paid(x) }, x.includes_vat ? "Included" : "Not included"]),
      note: mixed ? "Some of these prices include VAT and some don't, so they aren't added up." : `${money(came.reduce((n, x) => n + paid(x), 0))} in all, ${came[0]!.includes_vat ? "with" : "before"} VAT.`,
    });
  } else out.push({ title: "Deliveries that came", columns: [], rows: [], note: came ? "None were booked in for this time." : "Deliveries couldn't be read." });

  if (newest && products) {
    const low = toOrder(products, r.buying ?? { suppliers: [], bought_from: {}, packs: [], costs: {}, count: 0, deliveries: [] }).flatMap((g) => g.lines).sort((a, b) => b.option.sold - a.option.sold);
    out.push({
      title: "To order, as of today", columns: ["Product", ...(r.buying ? ["Order about"] : []), "Left", "Sold online in 8 weeks"], rows: low.slice(0, 15).map((x) => [nameOf(x.product, x.option), /* packs and reorder amounts come from Purchasing */ ...(r.buying ? [x.suggested] : []), x.option.onHand ?? 0, x.option.sold]),
      note: low.length ? `${plural(low.length, "product")} low or out today and still selling online.${low.length > 15 ? " These are the 15 that sold most. The rest are under Purchasing." : ""}` : "Nothing is low or out that has sold online in the last 8 weeks.",
    });
  } else if (newest && products === null) out.push({ title: "To order, as of today", columns: [], rows: [], note: "Today's stock couldn't be read, so what to order isn't shown." });
  return out;
}

/** One sheet each, with the headline first. */
export function sheets(r: Report, all: Section[]): Sheet[] {
  const wide = (c: Cell) => (c === null ? 0 : typeof c === "object" ? ("day" in c ? 17 : "bold" in c ? c.bold.length : 13) : String(c).length);
  // one with no rows still has something to say
  return all.filter((s) => s.rows.length || s.note).map((s, i) => {
    const table: Cell[][] = s.rows.length ? [s.columns.map((c) => ({ bold: c })), ...s.rows] : [], widths = !s.rows.length ? [60] : s.columns.map((_, x) => Math.min(60, Math.max(10, ...table.map((row) => wide(row[x] ?? null) + 2))));
    return { name: s.title, widths, rows: [...(i ? [] : [[{ bold: spanName(r.span) }], [headline(r)], []] as Cell[][]), ...table, ...(s.note ? [...(s.rows.length ? [[]] : []), [s.note]] : [])] };
  });
}
export const fileName = (s: Span) => `${SHOP_NAME} ${s.by === "month" ? `month ${s.from.slice(0, 7)}` : `week ${s.from}`}.xlsx`;

// ───────── an unusual drop in sales ─────────
export interface Drop { week: Span; took: number; usual: number }
/** The last finished week and the 4 before it: five Mondays, so the chart comes back in weeks. */
export const dropAsk = (week: Span) => askOf(new URLSearchParams({ by: "dates", from: addDays(week.from, -28), to: week.to }));
/**
 * The last finished week took less than half the usual, which is the middle of the 4 weeks before. Smaller falls are
 * ordinary. null = no drop; undefined = can't be told yet, as some of its sales may still be on their way.
 */
export function weekDrop(d: SalesPage, week: Span, at: number): Drop | null | undefined {
  if (PARTS.some((c) => d.on_record[c] && (knownTo(d, c, at) ?? "") < week.to)) return undefined;
  const weeks = d.chart.map((w) => w.sales?.all ?? 0), took = weeks.pop(), four = weeks.sort((a, b) => a - b);
  if (took === undefined || four.length !== 4) return undefined;
  const usual = Math.round((four[1]! + four[2]!) / 2);
  return took < usual / 2 ? { week, took, usual } : null;
}

// ───────── "last week's summary is ready" ─────────
const SEEN = "enterprise-dashboard.report";
/** The newest week opened on this device. */
const opened = () => { try { return localStorage.getItem(SEEN) ?? ""; } catch { return ""; } };
/** Last week, from early on Monday until it is opened on this device. */
export function readyWeek(now = new Date()): Span | null {
  const today = londonToday(now), week = finished("week", 1, today)[0], hour = Number(new Intl.DateTimeFormat("en-GB", { hour: "2-digit", hourCycle: "h23", timeZone: "Europe/London" }).format(now));
  return !week || (daysBetween(week.to, today) === 1 && hour < 6) || opened() >= week.from ? null : week;
}
export function seenWeek(s: Span) {
  if (s.by === "week" && opened() < s.from) try { localStorage.setItem(SEEN, s.from); } catch { /* asked again next time */ }
}
