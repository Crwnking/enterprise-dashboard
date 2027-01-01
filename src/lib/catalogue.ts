/**
 * Products and stock, loaded whole so search is instant. Home counts stock by the same rules, so both pages agree.
 */
import { useEffect, useState, useSyncExternalStore } from "react";
import { readWithCopy, type Result } from "./copies";
import { loadProblem } from "./load";
import { source } from "./source";

export interface Option {
  id: string;
  /** "" when the product has only one */
  title: string;
  /** the shop's own code, even when another item has the same one */
  sku: string;
  /** null = no price set */
  price: number | null;
  /** hundredths of a percent (2000 = 20%), null while nobody has decided */
  vat: number | null;
  /** why it has that rate, or none */
  vatNote: string | null;
  /** false = the rate only follows from the category so far, and nobody has checked it */
  vatConfirmed: boolean;
  tracked: boolean;
  min: number | null;
  /** null = never counted, which is not the same as none left */
  onHand: number | null;
  barcodes: string[];
  /** sold online in the last 8 weeks. Shop sales aren't included. */
  sold: number;
  /** when a person last counted it, null = still the number the website had */
  counted: string | null;
}
export interface Product { id: string; title: string; brand: string; category: string; image: string | null; options: Option[] }
export interface Clash { id: number; option: string; ours: number | null; theirs: number | null; channel: "website" | "till"; at: string; /** for one that is no longer on sale, so isn't in `products` */ name?: string }
export interface Catalogue { products: Product[]; clashes: Clash[]; location: string | null }
export type CatalogueResult = Result<Catalogue>;

export type StockState = "untracked" | "not_counted" | "out" | "low" | "ok";

export function stockState(o: Option): StockState {
  if (!o.tracked) return "untracked";
  if (o.onHand === null) return "not_counted";
  if (o.onHand <= 0) return "out";
  return o.min !== null && o.onHand <= o.min ? "low" : "ok";
}

/** Low or out, and sold in the last 8 weeks. */
export const needsReorder = (o: Option) =>
  o.tracked && o.onHand !== null && o.onHand <= (o.min ?? 0) && o.sold > 0;

/** None left of something that sold 3 or more in the last 8 weeks. */
export const bestSellerOut = (o: Option) => stockState(o) === "out" && o.sold >= 3;

export function stockCounts(products: Product[]) {
  const all = products.flatMap((p) => p.options).filter((o) => o.tracked);
  const n = (s: StockState) => all.filter((o) => stockState(o) === s).length;
  return { tracked: all.length, not_counted: n("not_counted"), out: n("out"), low: n("low"), reorder: all.filter(needsReorder).length };
}

const FRESH = 5 * 60_000;

/** What the server kept after a count. `onHand` leaves out items set aside for orders. `sent`: the website changes by itself, so nobody should type it in there. */
export interface Counted { onHand: number; setAside: number; elsewhere: number; at: string; sent?: boolean }

/** One copy for the whole app, so Stock and Products always agree and moving between them doesn't load it twice. */
interface Shared { result: CatalogueResult | null; error: string | null }
let shared: Shared = { result: null, error: null };
const watchers = new Set<() => void>();
const watch = (f: () => void) => { watchers.add(f); return () => { watchers.delete(f); }; };
const share = (change: Partial<Shared>) => { shared = { ...shared, ...change }; watchers.forEach((f) => f()); };

/** Loads and counts in the order they began, so a slow reply never replaces something newer. */
let turn = 0, applied = 0, busy = false;
let saves: { option: string; turn: number; kept: Counted }[] = [];

/** Puts saved counts on the list, unless it already holds that count or a later one. Both times are the server's. */
const withCounts = (c: Catalogue, list: { option: string; kept: Counted }[]): Catalogue => {
  if (!list.length) return c;
  const time = (iso: string | null) => (iso ? Date.parse(iso) : 0);
  const kept = new Map([...list].sort((a, b) => time(a.kept.at) - time(b.kept.at)).map((s) => [s.option, s.kept]));
  return { ...c, products: c.products.map((p) => !p.options.some((o) => kept.has(o.id)) ? p : { ...p, options: p.options.map((o) => {
    const k = kept.get(o.id);
    return k && time(k.at) > time(o.counted) ? { ...o, onHand: k.onHand, counted: k.at } : o;
  }) }) };
};

async function load(force: boolean) {
  const held = shared.result;
  if (!force && (busy || (held && held.source !== "cached" && Date.now() - Date.parse(held.fetchedAt) < FRESH))) return;
  busy = true;
  const began = ++turn;
  /** False once a newer load has answered. */
  const wanted = () => began >= applied;
  try {
    const read = await readWithCopy("catalogue", "", () => source.catalogue());
    if (!wanted()) return;
    applied = began;
    saves = saves.filter((s) => s.turn > began);
    // With no connection, what is on screen already is at least as new as the copy on the device.
    if (read.source === "cached" && shared.result) return share({ error: loadProblem(null, "the latest products") });
    share({ result: { ...read, data: withCounts(read.data, saves) }, error: read.source === "cached" ? loadProblem(null, "the latest products") : null });
  } catch (e) {
    if (wanted()) share({ error: loadProblem(e, "the latest products") });
  } finally { busy = false; }
}

/** Shows a saved count straight away, without loading everything again. */
function counted(option: string, kept: Counted) {
  if (!shared.result) return;
  saves.push({ option, turn: ++turn, kept });
  share({ result: { ...shared.result, data: withCounts(shared.result.data, [{ option, kept }]) } });
}

/** Shows a saved choice (a category, a VAT rate) straight away. A load that began before it is dropped, as it may not hold it. */
export type Patch = (change: (c: Catalogue) => Catalogue) => void;
function patch(change: (c: Catalogue) => Catalogue) {
  if (!shared.result) return;
  applied = ++turn;
  share({ result: { ...shared.result, data: change(shared.result.data) } });
}

/** `refresh` answers whether it worked. */
const refresh = () => load(true).then(() => !shared.error);

export function useCatalogue() {
  const { result, error } = useSyncExternalStore(watch, () => shared);
  const [, redraw] = useState(0);
  useEffect(() => {
    void load(false);
    const again = () => { if (document.visibilityState === "visible") void load(false); };
    const online = () => void load(true);
    // Every minute: redraw "updated 3 minutes ago", and look for changes once it is 5 minutes old.
    const timer = window.setInterval(() => { redraw((n) => n + 1); again(); }, 60_000);
    document.addEventListener("visibilitychange", again);
    window.addEventListener("online", online);
    return () => { window.clearInterval(timer); document.removeEventListener("visibilitychange", again); window.removeEventListener("online", online); };
  }, []);
  return { result, error, refresh, counted, patch };
}

/** One choice of a VAT rate. `was`, `sure` and `category` are what the person saw, so a source can refuse all of it ("changed") if any of that is different now. `rate` null takes the tick off. */
export interface VatChoice { id: string; rate: number | null; was: number | null; sure: boolean; category: string }

/** The list with these VAT rates chosen. */
export const withVat = (c: Catalogue, items: VatChoice[]): Catalogue => {
  const to = new Map(items.map((i) => [i.id, i.rate]));
  return { ...c, products: c.products.map((p) => !p.options.some((o) => to.has(o.id)) ? p : { ...p, options: p.options.map((o) => {
    const rate = to.get(o.id);
    return rate === undefined ? o : rate === null ? { ...o, vatConfirmed: false } : { ...o, vat: rate, vatConfirmed: true, vatNote: o.vat === rate ? o.vatNote : "Chosen by hand." };
  }) }) };
};
/** The list with one product in another category. A rate nobody confirmed only followed the old one, so it goes. */
export const withCategory = (c: Catalogue, id: string, category: string): Catalogue => ({ ...c, products: c.products.map((p) => p.id !== id || p.category === category ? p
  : { ...p, category, options: p.options.map((o) => (o.vatConfirmed ? o : { ...o, vat: null, vatNote: "Somebody chose this product's category by hand, so its VAT needs choosing too." })) }) });
