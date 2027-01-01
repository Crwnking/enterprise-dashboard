/** Made-up sales for the Sales page. Each day's total per channel is Home's own, so the two pages agree. */
import type { Product } from "../catalogue";
import { addDays, londonToday, type ByChannel, type ChannelTotals, type ReportChannel } from "../home";
import { daysBetween, FIRST_DAY, PARTS, PER_PAGE, type Ask, type Behind, type Channel, type Sale, type SalesPage, type See } from "../sales";
import { shelf } from "./catalogue";
import { pretend, pretending } from "./choice";
import { rng, sampleDay } from "./home";

interface Line { title: string; units: number; pence: number; product: string | null; category: string | null; named: boolean }
interface Made { id: string; day: string; hour: number; minute: number; channel: Channel; refund: boolean; pence: number; lines: Line[] }

const TYPED: Omit<Line, "pence"> = { title: "Typed amount (no product picked)", units: 1, product: null, category: null, named: false };
/** Daytime for the shop and the cafe, any waking hour online. */
const HOURS: Record<Channel, number[]> = { shop: [10, 11, 11, 12, 12, 13, 13, 14, 15, 15, 16, 17, 17], cafe: [10, 11, 11, 12, 12, 12, 13, 13, 14, 15, 15, 16], online: [6, 8, 9, 10, 12, 13, 15, 17, 18, 19, 20, 21, 22] };

const made = new Map<string, Made[]>();
let sold: Product[] | null = null;
function salesOn(day: string): Made[] {
  const known = made.get(day);
  if (known) return known;
  const which = pretending(), out: Made[] = [];
  if (which === "one") {
    if (day === londonToday()) out.push({ id: "one", day, hour: 12, minute: 40, channel: "shop", refund: false, pence: 425, lines: [{ ...TYPED, title: "Dish brush", product: "p", named: true, pence: 425 }] });
  } else if (which !== "empty") {
    const r = rng(Number(day.replace(/-/g, "")) + 31), pick = <T,>(xs: readonly T[]) => xs[Math.floor(r() * xs.length)]!;
    const products = (sold ??= shelf().products.filter((p) => !p.category.startsWith("73")).slice(0, 60)), worst = which === "worst";
    for (const channel of PARTS) {
      const { sales, orders } = sampleDay(day)[channel];
      const shares = Array.from({ length: orders }, () => 0.4 + r()), all = shares.reduce((a, b) => a + b, 0);
      let left = sales;
      shares.forEach((s, i) => {
        const pence = i === orders - 1 ? left : Math.round((sales * s) / all);
        left -= pence;
        const n = pence > 300 ? 1 + Math.floor(r() * 3) : 1;
        let rest = pence;
        const lines = Array.from({ length: n }, (_, k): Line => {
          const part = k === n - 1 ? rest : Math.floor(pence / n);
          rest -= part;
          if (channel === "cafe") return { ...TYPED, title: pick(["Pot of tea", "Pot of tea", "Coffee", "Elderflower fizz", "Soup of the day"]), named: true, pence: part };
          if (channel === "shop" && r() < 0.25) return { ...TYPED, pence: part };
          const p = products[Math.floor(r() ** 2 * products.length)]!;
          return { title: p.title, units: worst ? 1 + Math.floor(r() * 900) : 1 + Math.floor(r() * 3), pence: part, product: p.id, category: p.category === "0000" ? null : p.category, named: true };
        });
        const big = worst ? 37 : 1;
        out.push({ id: `${day}-${channel}-${i}`, day, hour: pick(HOURS[channel]), minute: Math.floor(r() * 60), channel, refund: false, pence: pence * big, lines: lines.map((l) => ({ ...l, pence: l.pence * big })) });
      });
      // Now and then a day gives back more than it took.
      if (worst && r() < 0.2) out.push({ id: `${day}-${channel}-back`, day, hour: 15, minute: 0, channel, refund: true, pence: -sales * 60, lines: [] });
    }
  }
  made.set(day, out);
  return out;
}

const between = (from: string, to: string) => Array.from({ length: Math.max(0, daysBetween(from, to) + 1) }, (_, i) => addDays(from, i)).flatMap(salesOn);
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
const inChannel = (c: ReportChannel) => (s: Made) => c === "all" || s.channel === c;

function totals(sales: Made[]): ByChannel {
  const of = (c: ReportChannel): ChannelTotals => {
    const mine = sales.filter(inChannel(c)), pence = sum(mine.map((s) => s.pence));
    return { sales_pence: pence, orders: mine.filter((s) => !s.refund).length, net_pence: Math.round(pence / 1.2), profit_pence: null, cost_coverage: 0 };
  };
  return { all: of("all"), shop: of("shop"), online: of("online"), cafe: of("cafe") };
}
const perChannel = (sales: Made[]): Record<ReportChannel, number> => { const t = totals(sales); return { all: t.all.sales_pence, shop: t.shop.sales_pence, online: t.online.sales_pence, cafe: t.cafe.sales_pence }; };

const counts = (sales: Made[]): Record<ReportChannel, number> => { const t = totals(sales); return { all: t.all.orders, shop: t.shop.orders, online: t.online.orders, cafe: t.cafe.orders }; };

function group<T, K>(xs: T[], key: (x: T) => K): Map<K, T[]> {
  const m = new Map<K, T[]>();
  for (const x of xs) { const k = key(x), g = m.get(k); if (g) g.push(x); else m.set(k, [x]); }
  return m;
}

const smaller = (x: string, y: string) => (x < y ? x : y);
export function samplePage(a: Ask): SalesPage {
  const days = daysBetween(a.from, a.to), grain = days < 32 ? "day" : days < 140 ? "week" : "month";
  const now = between(a.from, a.last), before = between(a.beforeFrom, a.beforeTo);
  const years = Number(a.from.slice(0, 4)) - Number(a.beforeFrom.slice(0, 4)), byDate = years > 0 && `${Number(a.beforeFrom.slice(0, 4)) + years}${a.beforeFrom.slice(4)}` === a.from;
  /** Where an earlier day sits on the chart. */
  const beside = (day: string) => (byDate ? `${Number(day.slice(0, 4)) + years}${day.slice(4) === "-02-29" ? "-02-28" : day.slice(4)}` : smaller(a.to, addDays(a.from, daysBetween(a.beforeFrom, day))));
  const slotOf = (day: string) => (grain === "day" ? day : grain === "month" ? day.slice(0, 7) : addDays(day, -((new Date(`${day}T12:00:00Z`).getUTCDay() + 6) % 7)));
  const nowBy = group(now, (s) => slotOf(s.day)), beforeBy = group(before, (s) => slotOf(beside(s.day)));
  const chart = [...group(Array.from({ length: days + 1 }, (_, i) => addDays(a.from, i)), slotOf)].map(([slot, own]) => (
    { from: own[0]!, to: own.at(-1)!, sales: own[0]! <= a.last ? perChannel(nowBy.get(slot) ?? []) : null, before: perChannel(beforeBy.get(slot) ?? []) }));

  const mine = now.filter(inChannel(a.channel)), then = before.filter(inChannel(a.channel));
  const lines = (xs: Made[]) => xs.flatMap((s) => s.lines.map((l) => ({ ...l, sale: s.id })));
  const ours = lines(mine), theirs = lines(then), keyOf = (l: Line) => l.product ?? l.title.toLowerCase();
  const wasItem = group(theirs.filter((l) => l.named), keyOf), wasCategory = group(theirs, (l) => l.category), nowHour = group(mine.filter((s) => !s.refund), (s) => s.hour), wasHour = group(then.filter((s) => !s.refund), (s) => s.hour);
  const items = [...group(ours.filter((l) => l.named), keyOf)].map(([key, ls]) => ({
    key, product_id: ls[0]!.product, title: ls[0]!.title, category: ls[0]!.category, sales_pence: sum(ls.map((l) => l.pence)), units: sum(ls.map((l) => l.units)), orders: new Set(ls.map((l) => l.sale)).size,
    profit_pence: null, before_pence: sum((wasItem.get(key) ?? []).map((l) => l.pence)), before_units: sum((wasItem.get(key) ?? []).map((l) => l.units)) }));
  const nowCategory = group(ours, (l) => l.category), codes = new Set([...nowCategory.keys(), ...wasCategory.keys()].filter((c): c is string => c !== null));
  const record = pretending() === "empty" ? {} : Object.fromEntries(PARTS.map((c) => [c, { first: FIRST_DAY, last: londonToday() }]));
  return {
    from: a.from, to: a.to, last_day: a.last, before_from: a.beforeFrom, before_to: a.beforeTo, channel: a.channel, grain, until: null, now: totals(now), before: totals(before), counts: { now: counts(now), before: counts(before) }, chart,
    hours: [...new Set([...nowHour.keys(), ...wasHour.keys()])].sort((x, y) => x - y).map((hour) => ({ hour, sales_pence: sum((nowHour.get(hour) ?? []).map((s) => s.pence)), before_pence: sum((wasHour.get(hour) ?? []).map((s) => s.pence)) })),
    categories: [...codes].map((code) => ({ code, sales_pence: sum((nowCategory.get(code) ?? []).map((l) => l.pence)), units: sum((nowCategory.get(code) ?? []).map((l) => l.units)), before_pence: sum((wasCategory.get(code) ?? []).map((l) => l.pence)) }))
      .sort((x, y) => y.sales_pence - x.sales_pence),
    items: items.sort((x, y) => y.sales_pence - x.sales_pence).slice(0, 50), different_items: items.length,
    lines_pence: sum(ours.map((l) => l.pence)), unnamed_pence: sum(ours.filter((l) => !l.named).map((l) => l.pence)), uncategorised_pence: sum(ours.filter((l) => !l.category).map((l) => l.pence)),
    before_unnamed_pence: sum(theirs.filter((l) => !l.named).map((l) => l.pence)), item_refunds_pence: 0, only_refunded_pence: 0,
    refunds_pence: -sum(mine.filter((s) => s.refund).map((s) => s.pence)), on_record: record, sync: pretend().home(a.last).sync,
  };
}

/** The time a London clock showed, as the source gives times: in UTC, an hour earlier in summer. */
const HOUR = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", hourCycle: "h23", timeZone: "Europe/London" });
export function fromLondon(day: string, hour: number, minute: number): string {
  const at = Date.parse(`${day}T${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}:00Z`);
  return new Date(Number(HOUR.format(at)) === hour ? at : at - 3_600_000).toISOString();
}

export function sampleBehind(a: Ask, see: See, skip: number): Behind {
  const fits = (l: Line) => (see.kind === "item" ? l.named && (l.product ?? l.title.toLowerCase()) === see.key : see.kind === "category" ? !!l.category?.startsWith(see.code) : true);
  const part = see.kind === "item" || see.kind === "category";
  const sales = between(see.kind === "days" ? see.from : a.from, see.kind === "days" ? see.to : a.last).filter(inChannel((see.kind === "all" && see.channel) || a.channel))
    .filter((s) => (see.kind === "hour" ? !s.refund && s.hour === see.hour : !part || s.lines.some(fits)))
    .sort((x, y) => (y.day + String(y.hour * 60 + y.minute).padStart(4, "0")).localeCompare(x.day + String(x.hour * 60 + x.minute).padStart(4, "0")));
  const rows = sales.map((s): Sale => ({
    order_id: s.id, at: fromLondon(s.day, s.hour, s.minute), channel: s.channel, refund: s.refund, sales_pence: s.pence,
    matched_pence: part ? sum(s.lines.filter(fits).map((l) => l.pence)) : s.pence, lines: s.lines.map((l) => ({ title: l.title, units: l.units, sales_pence: l.pence, named: l.named, fits: fits(l) })) }));
  return { count: rows.filter((r) => !r.refund).length, refunds: rows.filter((r) => r.refund).length, total_pence: sum(rows.map((x) => x.matched_pence)), rows: rows.slice(skip, skip + PER_PAGE) };
}
