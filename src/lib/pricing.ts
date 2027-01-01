/**
 * Pricing: what each option earns, prices that look wrong, and prices waiting to be typed into the website.
 * Nothing here says how many people will buy at another price: that would be a guess.
 */
import type { Option, Product } from "./catalogue";
import { readWithCopy, type Result } from "./copies";
import { money } from "./format";
import { source } from "./source";

export interface Plan { id: string; option: string; title: string; from: number; to: number; reason: string | null; status: "pending" | "approved" | "applied"; at: string; by: string | null; /** the website's price now */ now: number | null; /** see Panel */ link: string | null }
export interface Pricing {
  target_bp: number;
  /** by option, over the last 365 days, less what came back; profit is null while any cost is unknown */
  sold: Record<string, { units: number; pence: number; profit: number | null }>;
  /** by option, without VAT */
  costs: Record<string, { cost: number; since: string | null; supplier: string | null }>;
  plans: Plan[];
}
export type PricingResult = Result<Pricing>;
export interface SoldAt { pence: number; units: number; first: string; last: string }

// ───────── one price ─────────
export interface Earns { /** pence on each, without VAT, to show */ profit: number; /** the same before rounding, to work with */ exact: number; /** of the price without VAT, as a percentage */ margin: number }
/** What one sale earns, before card fees; null when the price, its VAT or the cost isn't known. */
export function earns(price: number | null, vat: number | null, cost: number | null | undefined): Earns | null {
  if (!price || vat === null || cost === null || cost === undefined) return null;
  const net = (price * 10_000) / (10_000 + vat);
  return { profit: Math.round(net - cost), exact: net - cost, margin: ((net - cost) / net) * 100 };
}

/** The lowest price that reaches the target, ending in .00 or .99, as shop prices mostly do. */
export function priceFor(cost: number, vat: number, targetBp: number): number {
  // whole numbers until the end, so a price that is exactly enough isn't pushed up by a rounding error
  const least = Math.ceil((cost * (10_000 + vat)) / (10_000 - targetBp) - 1e-9), pounds = Math.floor(least / 100) * 100;
  return least === pounds ? pounds : least <= pounds + 99 ? pounds + 99 : pounds + 100;
}

/** How many fewer could sell, or how many more must, for the same profit. A sum, not a forecast. null when either price earns nothing. */
export function sameProfit(was: Earns | null, next: Earns | null): { way: "fewer" | "more" | "same"; percent: number } | null {
  if (!was || !next || was.exact <= 0 || next.exact <= 0) return null;
  const units = was.exact / next.exact;
  if (units === 1) return { way: "same", percent: 0 };
  return units < 1 ? { way: "fewer", percent: Math.floor((1 - units) * 100 + 1e-9) } : { way: "more", percent: Math.ceil((units - 1) * 100 - 1e-9) };
}

// ───────── the three lists ─────────
export interface Row { product: Product; option: Option }
export interface Wrong extends Row { why: string }
/** "pack of 10" is the surest, so "Size 5 pack of 10" is 10 and not 5. */
const PACKS = [/\bpack of (\d{1,4})\b/i, /\b(\d{1,4}) ?(?:pcs?|pieces?|pack)\b/i];
const packIn = (title: string) => { for (const p of PACKS) { const m = p.exec(title); if (m && Number(m[1])) return { n: Number(m[1]), kind: title.replace(m[0], "").toLowerCase().replace(/[\s/,-]+/g, " ").trim() }; } return null; };
/** How many are in it, when its name says so. A size like "40 x 30 cm" isn't a count. */
export const packOf = (title: string): number | null => packIn(title)?.n ?? null;
const middle = (xs: number[]) => { const s = [...xs].sort((a, b) => a - b), i = s.length >> 1; return s.length % 2 ? s[i]! : (s[i - 1]! + s[i]!) / 2; };

export function looksWrong(products: Product[]): Wrong[] {
  const out: Wrong[] = [];
  for (const product of products) {
    const packs = product.options.flatMap((option) => { const p = packIn(option.title); return p && option.price ? [{ ...p, option, price: option.price, each: option.price / p.n }] : []; });
    const prices = product.options.flatMap((o) => (o.price ? [o.price] : [])), mid = prices.length >= 4 ? middle(prices) : null;
    type Pack = (typeof packs)[number];
    // One on its own is always dearer than one in a pack, and a 40 cm pot dearer than a 10 cm one. So a pack is set against the others of its own kind;
    // where there are too few of those, against every pack, and then only 50 times as dear is a slip.
    const fellows = (x: Pack, own: boolean) => packs.filter((y) => y !== x && y.n > 1 && (!own || y.kind === x.kind)).map((y) => y.each);
    const slipped = (x: Pack): number | null => { const own = fellows(x, true), any = fellows(x, false); return x.n === 1 ? null : own.length >= 2 ? (x.each > middle(own) * 4 ? middle(own) : null) : any.length >= 2 && x.each > middle(any) * 50 ? middle(own.length ? own : any) : null; };
    // Where one alone costs more than every pack of its kind, or a pack 50 times the usual price and far past its count, that price is the slip.
    const topPack = (x: Pack) => { const own = packs.filter((y) => y.n > 1 && y.kind === x.kind); return x.n === 1 && own.length >= 2 ? own.reduce((a, b) => (b.price > a.price ? b : a)) : null; };
    const overAll = (x: Pack) => { const top = topPack(x); return top && x.price > top.price ? top : null; };
    const farPack = (x: Pack) => mid !== null && x.price > mid * 50 && x.price > mid * x.n * 4;
    const isSlip = (x: Pack) => slipped(x) !== null || overAll(x) !== null || farPack(x);
    for (const option of product.options) {
      if (option.price === 0) { out.push({ product, option, why: (option.onHand ?? 0) > 0 ? "Priced at £0.00 and in stock, so anyone can order it for nothing." : "Priced at £0.00. It would be free as soon as stock is added." }); continue; }
      const p = packs.find((x) => x.option === option), usual = p ? slipped(p) : null;
      // sizes and full sets are fairly 20 times dearer; 50 times is a slipped decimal point
      const far = mid !== null && (option.price ?? 0) > mid * 50;
      if (!p) { if (far) out.push({ product, option, why: `${money(option.price!)}, when ${money(Math.round(mid!))} is usual for this product.` }); continue; }
      const smaller = packs.filter((x) => x.kind === p.kind && x.n < p.n && x.price > p.price && !isSlip(x)).sort((a, b) => a.n - b.n)[0];
      if (usual !== null) out.push({ product, option, why: `${money(Math.round(p.each))} for each one in the pack, when ${money(Math.round(usual))} is usual for this product. At that, ${p.n} would be about ${money(Math.round(usual * p.n))}.` });
      else if (overAll(p)) out.push({ product, option, why: `Costs more than the pack of ${overAll(p)!.n} of the same kind, which is ${money(overAll(p)!.price)}.` });
      else if (farPack(p)) out.push({ product, option, why: `${money(p.price)}, when ${money(Math.round(mid!))} is usual for this product.` });
      else if (smaller) out.push({ product, option, why: `Costs less than ${smaller.n === 1 ? "one on its own" : `the pack of ${smaller.n} of the same kind`}, which is ${money(smaller.price)}.` });
    }
  }
  // free ones that can be ordered now come first
  return out.sort((a, b) => Number(b.option.price === 0 && (b.option.onHand ?? 0) > 0) - Number(a.option.price === 0 && (a.option.onHand ?? 0) > 0) || (b.option.price ?? 0) - (a.option.price ?? 0));
}

export interface Low extends Row { earns: Earns; cost: number; year: Pricing["sold"][string] | null }
/** The same thing wrong with many options of one product makes one row, as it is one job. */
export function oneRowEach(wrong: Wrong[]): (Wrong & { more: number })[] {
  const by = new Map<string, Wrong & { more: number }>();
  for (const w of wrong) { const key = w.option.price === 0 ? `${w.product.id} ${w.why}` : w.option.id, had = by.get(key); if (had) had.more += 1; else by.set(key, { ...w, more: 0 }); }
  return [...by.values()];
}

/** Below cost first, then under the target; inside each, the ones that sold most. */
export function lowProfit(products: Product[], p: Pricing): Low[] {
  return products.flatMap((product) => product.options.flatMap((option): Low[] => {
    const cost = p.costs[option.id]?.cost, e = earns(option.price, option.vat, cost);
    return e && e.margin * 100 < p.target_bp ? [{ product, option, earns: e, cost: cost!, year: p.sold[option.id] ?? null }] : [];
  })).sort((a, b) => Number(b.earns.profit < 0) - Number(a.earns.profit < 0) || (b.year?.pence ?? 0) - (a.year?.pence ?? 0) || a.earns.margin - b.earns.margin);
}

/** Sold in the last year with no cost, best sellers first. */
export const needsCost = (products: Product[], p: Pricing): (Row & { year: Pricing["sold"][string] })[] =>
  products.flatMap((product) => product.options.flatMap((option) => { const year = p.sold[option.id]; return year && year.units > 0 && !p.costs[option.id] ? [{ product, option, year }] : []; }))
    .sort((a, b) => b.year.pence - a.year.pence);

// ───────── reading and saving ─────────
export const loadPricing = (): Promise<PricingResult> => readWithCopy("pricing", "", () => source.pricing());

export interface Panel { /** the address of the product's own page where its price is changed, if there is one */ link: string | null; sold_at: SoldAt[] }
