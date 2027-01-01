/** Made-up sales for Home. One small sum for each day, so every page that adds days up agrees. */
import { addDays, type ByChannel, type ChannelTotals, type HomeSummary, type ReportChannel } from "../home";
import { sampleCatalogue, shelf } from "./catalogue";
import { stockCounts } from "../catalogue";
import { syncNow } from "./sync";

const PARTS = ["shop", "online", "cafe"] as const;

/** Small deterministic random so the demo looks the same on every reload. */
export function rng(seed: number) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32);
}

const SAMPLE_COVERAGE = 0.96;

function totals(sales: number, orders: number): ChannelTotals {
  const net = Math.round(sales / 1.18);
  return { sales_pence: sales, orders, net_pence: net,
           profit_pence: Math.round(net * SAMPLE_COVERAGE * 0.46), cost_coverage: SAMPLE_COVERAGE };
}

/** One made-up day. Seeded by its date, so today, the week and the year always agree. */
export function sampleDay(iso: string): Record<(typeof PARTS)[number], { sales: number; orders: number }> {
  const r = rng(Number(iso.replace(/-/g, "")));
  r();
  const growth = 1 + (Number(iso.slice(0, 4)) - 2024) * 0.05;
  const make = (base: number, spread: number, basket: number) => {
    const sales = Math.round((base + r() * spread) * growth);
    return { sales, orders: Math.max(1, Math.round(sales / basket)) };
  };
  return { shop: make(30_000, 26_000, 2400), online: make(22_000, 20_000, 2900), cafe: make(9000, 9000, 850) };
}

export function sampleRange(from: string, to: string): ByChannel {
  const sum = { shop: { sales: 0, orders: 0 }, online: { sales: 0, orders: 0 }, cafe: { sales: 0, orders: 0 } };
  for (let d = from; d <= to; d = addDays(d, 1)) {
    const one = sampleDay(d);
    for (const p of PARTS) { sum[p].sales += one[p].sales; sum[p].orders += one[p].orders; }
  }
  const t = (p: (typeof PARTS)[number]) => totals(sum[p].sales, sum[p].orders);
  return {
    all: totals(PARTS.reduce((n, p) => n + sum[p].sales, 0), PARTS.reduce((n, p) => n + sum[p].orders, 0)),
    shop: t("shop"), online: t("online"), cafe: t("cafe"),
  };
}

function sampleSales(iso: string): Record<ReportChannel, number> {
  const c = sampleRange(iso, iso);
  return { all: c.all.sales_pence, shop: c.shop.sales_pence, online: c.online.sales_pence, cafe: c.cafe.sales_pence };
}

/** Which of the demo's products lead the week, and their share of it. */
const LEADERS: [product: number, share: number][] = [[15, 0.09], [32, 0.07], [0, 0.06], [22, 0.05], [3, 0.03]];

export function sampleHome(day: string): HomeSummary {
  const dow = (new Date(`${day}T12:00:00Z`).getUTCDay() + 6) % 7; // Monday = 0
  const from = addDays(day, -dow);
  const week_days = Array.from({ length: 7 }, (_, i) => ({
    day: addDays(from, i),
    sales: i > dow ? null : sampleSales(addDays(from, i)),
    previous: sampleSales(addDays(from, i - 7)),
  }));
  const week = sampleRange(from, day);
  const lastYear = String(Number(day.slice(0, 4)) - 1);
  const sameDayLastYear = `${lastYear}${day.slice(4) === "-02-29" ? "-02-28" : day.slice(4)}`;
  const yearStart = `${day.slice(0, 4)}-01-01`;
  const { products, clashes } = shelf(), { waiting, barcodes } = syncNow(), titles = sampleCatalogue().products;
  return {
    day, compare_day: addDays(day, -7), compare_until: null,
    today: sampleRange(day, day), compare_today: sampleRange(addDays(day, -7), addDays(day, -7)),
    week: { from, to: day, current: week, previous: sampleRange(addDays(from, -7), addDays(day, -7)) },
    week_days,
    year: { from: yearStart, to: day, current: sampleRange(yearStart, day),
            previous: sampleRange(`${lastYear}-01-01`, sameDayLastYear) },
    stock: stockCounts(products),
    top_items: LEADERS.map(([n, share]) => {
      const { title, options } = titles[n]!, price = options[0]!.price!, units = Math.max(1, Math.round((week.all.sales_pence * share) / price));
      return { title, units, sales_pence: units * price };
    }).sort((a, b) => b.sales_pence - a.sales_pence),
    sync: [
      { channel: "website", last_success_at: new Date(Date.now() - 4 * 60_000).toISOString(),
        last_failure_at: null, last_error: null, consecutive_failures: 0 },
      { channel: "till", last_success_at: new Date(Date.now() - 2 * 60_000).toISOString(),
        last_failure_at: null, last_error: null, consecutive_failures: 0 },
    ],
    last_order_at: new Date(Date.now() - 9 * 60_000).toISOString(),
    // counted from the other pages, so each link opens what it promises
    todo: { uncategorised: products.filter((p) => p.category === "0000").length, pending_changes: waiting.length, stock_clashes: clashes.length,
            barcode_clashes: barcodes.length, vat_unknown: products.filter((p) => p.options.some((o) => o.vat === null)).length },
  };
}
