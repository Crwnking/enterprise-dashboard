/** Purchasing: what each delivery cost, and what to order. What the page says before saving is what is saved. */
import { needsReorder, type Option, type Product } from "./catalogue";
import { readWithCopy, type Result } from "./copies";
import { londonToday } from "./home";
import { SHOP_NAME } from "./shop";
import { source } from "./source";

export type StockSaid = "added" | "on_shelf" | "counted_since" | "not_counted" | "not_tracked";
export interface Supplier { id: string; name: string; /** as on its last delivery; null = none yet */ includes_vat: boolean | null }
export interface DeliveryLine { option: string; title: string; packs: number; pack_size: number; pack_pence: number; vat: number | null; item_pence: number | null; stock: StockSaid }
export interface Delivery {
  id: string; supplier: string; day: string; reference: string | null; includes_vat: boolean; on_shelf: boolean;
  saved_at: string; by: string | null; undone_at: string | null; lines: DeliveryLine[];
}
export interface Purchasing {
  suppliers: Supplier[];
  /** product id to supplier id */
  bought_from: Record<string, string>;
  packs: { supplier: string; option: string; size: number }[];
  /** by option: the cost of one without VAT, and how many it is usually ordered in */
  costs: Record<string, { cost: number | null; reorder: number | null }>;
  /** all of them; `deliveries` holds the newest */
  count: number;
  deliveries: Delivery[];
}
export type PurchasingResult = Result<Purchasing>;
export interface Saved { id: string; undone: boolean; items: number; /** products whose cost was already set for a later day */ kept: number; stock: Partial<Record<StockSaid, number>> }

/** As typed: a half-finished number is kept as it is. */
export interface DraftLine { key: string; option: string; packs: string; size: string; price: string; /** chosen here, for a product with no rate */ vat: number | null }
export interface Draft { id: string; supplier: string; day: string; reference: string; includes_vat: boolean; /** the VAT switch was set by hand, so a supplier's usual one leaves it alone */ vat_set: boolean; /** a save was tried, so a list that arrives late mustn't change what a second try sends; another supplier may */ vat_held: boolean; on_shelf: boolean;
  /** by option, once asked: whether a count made the same day had these goods in it */ counted: Record<string, boolean>; lines: DraftLine[] }

export const newDraft = (): Draft => ({ id: crypto.randomUUID(), supplier: "", day: londonToday(), reference: "", includes_vat: false, vat_set: false, vat_held: false, on_shelf: false, counted: {}, lines: [] });

// ───────── what was typed ─────────
/** "12", "12.5", "£1,250.00" in pence, and "7,20" as £7.20; null when it isn't an amount. */
export function pence(text: string): number | null {
  let t = text.replace(/[£\s]/g, "");
  if (/^\d+,\d{1,2}$/.test(t)) t = t.replace(",", ".");
  else if (/^\d{1,3}(,\d{3})+(\.\d{0,2})?$/.test(t)) t = t.replace(/,/g, "");
  if (!/^\d{1,6}(\.\d{0,2})?$|^\.\d{1,2}$/.test(t)) return null;
  const [pounds, rest = ""] = t.split(".");
  return Number(pounds || 0) * 100 + Number(rest.padEnd(2, "0"));
}
export function whole(text: string): number | null {
  const t = text.replace(/\s|,(?=\d{3}$)/g, "");
  return /^\d{1,6}$/.test(t) && Number(t) >= 1 && Number(t) <= 100_000 ? Number(t) : null;
}

export interface Cost { items: number; /** one item without VAT; null = all free, or something is still missing */ item: number | null; needsVat: boolean; free: boolean }

/** One product's cost over all its lines, or null while any of them isn't finished. */
export function costOf(d: Draft, o: Option): Cost | null {
  let items = 0, total = 0, needsVat = false;
  for (const l of d.lines.filter((x) => x.option === o.id)) {
    const packs = whole(l.packs), size = whole(l.size), price = pence(l.price);
    if (packs === null || size === null || price === null) return null;
    const vat = l.vat ?? o.vat;
    if (d.includes_vat && price > 0 && vat === null) needsVat = true;
    items += packs * size;
    total += (packs * price * 10_000) / (d.includes_vat ? 10_000 + (vat ?? 0) : 10_000);
  }
  return { items, item: needsVat || total === 0 ? null : Math.max(1, Math.round(Number((total / items).toFixed(6)))), needsVat, free: total === 0 };
}

/** What is left of the price without VAT, as a percentage, or null when the price or its VAT isn't known. */
export function margin(o: Option, cost: number): number | null {
  if (!o.price || o.vat === null) return null;
  const net = (o.price * 10_000) / (10_000 + o.vat);
  return Math.round(((net - cost) / net) * 100);
}

/** A question worth asking before saving: the wrong pack size is the usual reason. */
export function worry(o: Option, cost: number, was: number | null): string | null {
  const m = margin(o, cost);
  if (m !== null ? m < 0 : !!o.price && cost > o.price) return "That's more than it sells for. Is the pack size right?";
  if (was && (cost > was * 2 || cost < was / 2)) return `That's very different from last time. Is the pack size right?`;
  return null;
}

/** What is wrong with one line's boxes, or null when they're all fine. */
export function wrongBox(l: DraftLine): string | null {
  if (whole(l.packs) === null) return l.packs.trim() ? "Packs needs a whole number, like 2." : "Fill in how many packs came.";
  if (whole(l.size) === null) return l.size.trim() ? "Items in a pack needs a whole number, like 6." : "Fill in how many are in a pack.";
  if (pence(l.price) === null) return l.price.trim() ? "The price needs to be an amount, like 7.20." : "Fill in the price for a pack. Use 0 if it was free.";
  return null;
}
const nameIn = (options: Map<string, { option: Option; product?: Product }>, id: string) => { const o = options.get(id)!; return o.product ? nameOf(o.product, o.option) : o.option.title || "one product"; };
const MOST_ITEMS = 100_000;
/** Old invoices can be booked in too, to start the costs off. */
export const EARLIEST = "2000-01-01";
/** The first thing still missing, in words, or null when it can be saved. */
export function missing(d: Draft, options: Map<string, { option: Option; product?: Product }>, today = londonToday()): string | null {
  if (!d.supplier.trim()) return "Say who it came from.";
  if (d.supplier.trim().length > 80) return "The supplier's name is too long.";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d.day) || d.day < EARLIEST) return "Choose the day it came.";
  if (d.day > today) return "That day hasn't come yet.";
  if (!d.lines.length) return "Add what came.";
  if (d.lines.length > 500) return "One delivery holds up to 500 lines. Save the rest as a second one.";
  for (const l of d.lines) {
    const o = options.get(l.option)?.option;
    if (!o) return "One of these products is no longer on sale. Take it off the list.";
    const c = costOf(d, o);
    if (!c) return `${wrongBox(l) ?? wrongBox(d.lines.find((x) => x.option === l.option && wrongBox(x))!)} (${nameIn(options, l.option)})`;
    if (c.items > MOST_ITEMS) return `That's ${c.items.toLocaleString("en-GB")} of ${nameIn(options, l.option)}, which is too many. Check the packs and items.`;
    if (c.needsVat) return "Choose the VAT rate where it's asked for.";
  }
  return null;
}

// ───────── what to order ─────────
export interface OrderLine { product: Product; option: Option; suggested: number; pack: number }
export interface OrderGroup { supplier: Supplier | null; lines: OrderLine[] }

/** The same invoice, already booked in and not undone. */
export const already = (d: Draft, p: Purchasing): Delivery | undefined => {
  const same = (a: string, b: string) => a.trim().replace(/\s+/g, " ").toLowerCase() === b.trim().replace(/\s+/g, " ").toLowerCase();
  return d.reference.trim() ? p.deliveries.find((x) => !x.undone_at && x.id !== d.id && x.reference && same(x.reference, d.reference) && same(x.supplier, d.supplier)) : undefined;
};

/** Low or out and still selling, for each supplier, by name; the ones without a supplier come last. */
export function toOrder(products: Product[], p: Purchasing): OrderGroup[] {
  const packs = new Map(p.packs.map((x) => [`${x.supplier} ${x.option}`, x.size])), by = new Map<string, OrderLine[]>();
  for (const product of products) for (const option of product.options.filter(needsReorder)) {
    const supplier = p.bought_from[product.id] ?? "", pack = packs.get(`${supplier} ${option.id}`) ?? 1;
    const wanted = p.costs[option.id]?.reorder ?? option.sold;
    by.set(supplier, [...(by.get(supplier) ?? []), { product, option, pack, suggested: Math.max(1, Math.ceil(wanted / pack)) * pack }]);
  }
  const known = p.suppliers.filter((s) => by.has(s.id)).map((s): OrderGroup => ({ supplier: s, lines: by.get(s.id)! }));
  const rest = [...by].filter(([id]) => !p.suppliers.some((s) => s.id === id)).flatMap(([, l]) => l);
  return [...known, ...(rest.length ? [{ supplier: null, lines: rest }] : [])];
}

export const nameOf = (product: Product, option: Option) => `${product.title}${option.title ? `, ${option.title}` : ""}`;

/** What is sent. No prices, and nothing with a 0. */
export function orderText(lines: { line: OrderLine; qty: number }[]): string {
  return [`Order from ${SHOP_NAME}`, "", ...lines.filter((x) => x.qty > 0).map(({ line, qty }) => `${qty} x ${nameOf(line.product, line.option)}${line.option.sku ? ` (${line.option.sku})` : ""}`)].join("\n");
}

// ───────── reading it ─────────
export const loadPurchasing = (limit = 50): Promise<PurchasingResult> => readWithCopy("purchasing", "", () => source.purchasing(limit));
