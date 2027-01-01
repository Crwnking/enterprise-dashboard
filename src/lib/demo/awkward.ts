/** Ugly but believable data, to see what breaks before anybody else does. Add ?data=worst, ?data=one or ?data=empty to the address. */
import { stockCounts, type Catalogue, type Option, type Product } from "../catalogue";
import type { ByChannel, ChannelTotals, HomeSummary } from "../home";
import type { Issue, IssueKind, SyncInfo } from "../sync";
import { CATEGORIES } from "../taxonomy";
import { madeUpBarcode } from "./catalogue";
import type { Pretend } from "./choice";
import { sampleHome } from "./home";
import { sampleSync } from "./sync";

const LONG = "Extra Large Frost Resistant Reclaimed Terracotta Planter with Drip Tray, Hand Finished for Patios, Balconies, Porches and Conservatories, Weathered Sage Green (Pack of 3)";
const UNBROKEN = "PersonalisedGiftWrapAndMatchingEnvelopes_ForestGreen_SpringSummer_2026/2027";
const minsAgo = (n: number) => new Date(Date.now() - n * 60_000).toISOString();

const option = (id: string, o: Partial<Option> = {}): Option => ({
  id, title: "", sku: `EX${id}`, price: 475, vat: 2000, vatNote: "An example rate, set by its category.", vatConfirmed: false, tracked: true, min: 3, onHand: 8, barcodes: [], sold: 0, counted: null, ...o });

/** Big enough to be slow if a page drew all of it: 2,400 products. The first few are the difficult ones. */
function worstCatalogue(): Catalogue {
  const hard: Omit<Product, "id" | "category">[] = [
    { title: LONG, brand: "Example Pots Outdoor Pottery, Planters & Garden Ornaments Wholesale Ltd", image: "/icon.svg", options: [
      option("w0-0", { title: "Large / Sage Green with Weathered Copper Rim / Pack of 12", onHand: -12, price: 999_999, sold: 1_284,
                       sku: "EX-TERRACOTTA-PLANTER-XL-SAGEGREEN-DRIPTRAY-PK3", barcodes: [1, 2, 3].map(madeUpBarcode) }),
      option("w0-1", { title: "S", onHand: 99_999, price: 1, vat: null, counted: minsAgo(1) })] },
    { title: "Q", brand: "", image: null, options: [option("w1-0", { onHand: 0, price: 10, sku: "", min: null })] },
    { title: UNBROKEN, brand: "Sample Homeware", image: "/no-such-picture.png", options: [option("w2-0", { onHand: 1, sku: "EX_LONG_CODE_WITH_NO_SPACE_WHERE_A_LINE_CAN_BREAK" })] },
    { title: "Café crème enamel jug, żółty 50 cl สีเหลือง", brand: "Przykładowy Ogród", image: null, options: [option("w3-0", { onHand: null, price: null, vat: null })] },
    { title: "Greeting card 🌿👩‍👩‍👧 <b>\"Happy New Home\"</b> &amp; envelope", brand: "Sample Cards", image: null, options: [option("w4-0", { onHand: 2 })] },
    { title: "Chalky furniture paint", brand: "Example Paints", image: null, options: Array.from({ length: 100 }, (_, i) =>
      option(`w5-${i}`, { title: `Shade ${i + 1}`, price: i ? 350 + i : 100_000, onHand: i % 7, barcodes: i % 2 ? [madeUpBarcode(500 + i)] : [] })) },
  ];
  const filler = Array.from({ length: 2_400 - hard.length }, (_, i): Omit<Product, "id" | "category"> => ({
    title: `Storage box ${i + 1}`, brand: i % 3 ? "Example Pots" : "", image: null,
    options: Array.from({ length: i < 1_500 && i % 2 ? 3 : 1 }, (_, n) => option(`f${i}-${n}`, { title: i % 2 ? ["Small", "Medium", "Large"][n]! : "", onHand: (i * 7 + n) % 9 })) }));
  return {
    products: [...hard, ...filler].map((p, i) => ({ ...p, id: `w${i}`, category: CATEGORIES[i % CATEGORIES.length]!.code })),
    location: "demo",
    clashes: ["w0-0", "w1-0", "gone", "w3-0", "w5-0", "w5-1", "w5-2"].map((o, i) => (
      { id: i + 1, option: o, ours: i ? 7 : null, theirs: i ? 99_999 : -12, channel: i % 2 ? "till" : "website", at: minsAgo(3_000 * i + 1) })),
  };
}

function worstSync(): SyncInfo {
  let id = 0;
  const some = (kind: IssueKind, n: number, detail: string): Issue[] => Array.from({ length: n }, () => (
    { id: ++id, channel: "website", kind, external_id: `product-with-a-very-long-number-${90_000_000_000 + id}`, detail }));
  return {
    sync: [
      { channel: "website", last_success_at: minsAgo(4_000), last_failure_at: minsAgo(1), consecutive_failures: 1_284,
        last_error: "The website answered 503 Service Unavailable (request https://shop.example.com/api/orders) after 5 tries, and then the connection closed before the headers arrived" },
      { channel: "till", last_success_at: minsAgo(1), last_failure_at: null, consecutive_failures: 0, last_error: "1 record couldn't be read" },
    ],
    polled: sampleSync().polled.map((p) => ({ ...p, last_polled_at: minsAgo(4_000) })),
    issues: [...some("bad_barcode", 600, `Barcode "${UNBROKEN}" is not a usable barcode`), ...some("duplicate_sku", 150, `Product code "EX1" is also on ${LONG}`),
             ...some("negative_stock", 30, "The channel said -12 in stock, so it starts at 0"), ...some("order_failed", 2, "Order EX-100001: the lines add up to £1,234.56 but the order says £1,234.57"),
             ...some("product_failed", 1, "The product has 900 options, which is too many to read")],
    barcodes: [{ id: 1, value: madeUpBarcode(1), item: LONG, other: UNBROKEN }],
    sharing: { enabled: true, count: 1284, first: [{ item: "Professional Quality Weatherproof Outdoor Furniture Paint, Extra Large Tin, Ultra Matt Weathered Driftwood Grey 2.5 litres", change: -12, error: "Permission missing: change stock." }, { item: "Twine", change: 1000, error: null }] }, waiting: [{ id: "w1", summary: `Change the VAT rate on 1,000 products, starting with ${LONG}`, affected_count: 1_000, created_at: minsAgo(90) }],
  };
}

const total = (sales: number, orders: number, profit: number | null = null, cover: number | null = null): ChannelTotals => (
  { sales_pence: sales, orders, net_pence: Math.round(sales / 1.2), profit_pence: profit, cost_coverage: cover });
const by = (all: ChannelTotals, shop: ChannelTotals, online: ChannelTotals, cafe: ChannelTotals): ByChannel => ({ all, shop, online, cafe });

function worstHome(day: string): HomeSummary {
  const base = sampleHome(day), sync = worstSync();
  const daily = [1_234_567, 99, 0, -450_000, 812_345, 64_250, 1];
  const each = (n: number) => ({ all: n, shop: -n, online: n * 2, cafe: 0 });
  return {
    ...base, compare_until: "15:30",
    today: by(total(1_234_567, 1_284), total(-120_450, 3), total(1_352_917, 1_280), total(2_100, 1)),
    compare_today: by(total(150, 1), total(-50_000, 1), total(0, 0), total(2_100, 1)),
    week: { ...base.week, current: by(total(-2_047_012, 4_096, -1_234_567, 0.07), total(1, 1), total(0, 0), total(0, 0)),
            previous: by(total(99_999_999, 12_345, 1_234_567, 0.99), total(0, 0), total(1, 1), total(0, 0)) },
    week_days: base.week_days.map((d, i) => ({ ...d, sales: d.sales && each(daily[i]!), previous: each(daily[6 - i]!) })),
    year: { ...base.year, current: by(total(123_456_789, 48_211, -12_345_678, 0.07), total(1, 1), total(1, 1), total(1, 1)),
            previous: by(total(98_765_432, 39_004, 34_567_890, 0.07), total(1, 1), total(1, 1), total(1, 1)) },
    stock: stockCounts(worstCatalogue().products),
    top_items: [LONG, UNBROKEN, "Q", "Café crème enamel jug สีเหลือง", "Chalky furniture paint"].map((title, i) => (
      { title, units: [1_284, 1, 99, 3, 2][i]!, sales_pence: [1_234_567, 999_999, 10, 1, -450][i]! })),
    sync: sync.sync, last_order_at: minsAgo(4_000),
    todo: { uncategorised: 1_900, pending_changes: 1, stock_clashes: 7, barcode_clashes: 1, vat_unknown: 2_400 },
  };
}

/** One of everything: the words have to be right for a single one. */
export const ONE: Pretend = {
  catalogue: () => ({ products: [{ id: "p", title: "Dish brush", brand: "Example Pots", category: "0000", image: null, options: [option("o", { price: 425, onHand: 1, min: 1, sold: 1, vat: null })] }], clashes: [], location: "demo" }),
  sync: () => ({ ...sampleSync(), issues: sampleSync().issues.slice(0, 1), barcodes: [], waiting: [] }),
  home: (day) => {
    const base = sampleHome(day), one = by(total(425, 1, 140, 1), total(425, 1, 140, 1), total(0, 0), total(0, 0));
    return { ...base, today: one, week: { ...base.week, current: one }, stock: stockCounts(ONE.catalogue().products),
             top_items: [{ title: "Dish brush", units: 1, sales_pence: 425 }],
             todo: { uncategorised: 1, pending_changes: 0, stock_clashes: 0, barcode_clashes: 0, vat_unknown: 1 } };
  },
};

/** Nothing yet, as on the first day. */
export const EMPTY: Pretend = {
  catalogue: () => ({ products: [], clashes: [], location: null }),
  sync: () => ({ sync: [], polled: [], issues: [], barcodes: [], waiting: [], sharing: null }),
  home: (day) => {
    const base = sampleHome(day), none = by(total(0, 0), total(0, 0), total(0, 0), total(0, 0)), zero = { all: 0, shop: 0, online: 0, cafe: 0 };
    return { ...base, today: none, compare_today: none, week: { ...base.week, current: none, previous: none }, year: { ...base.year, current: none, previous: none },
             week_days: base.week_days.map((d) => ({ ...d, sales: d.sales && zero, previous: zero })), stock: stockCounts([]), top_items: [], sync: [], last_order_at: null,
             todo: { uncategorised: 0, pending_changes: 0, stock_clashes: 0, barcode_clashes: 0, vat_unknown: 0 } };
  },
};

/** Everything that could break a layout at once. */
export const WORST: Pretend = { home: worstHome, catalogue: worstCatalogue, sync: worstSync };
