/** Made-up suppliers and deliveries. */
import type { Option, Product } from "../catalogue";
import { addDays, londonToday } from "../home";
import { LoadError } from "../load";
import { costOf, nameOf, pence, whole, type Delivery, type DeliveryLine, type Draft, type Purchasing, type Saved, type StockSaid, type Supplier } from "../purchasing";
import { addStock, shelf } from "./catalogue";
import { pretending } from "./choice";

let made: Purchasing | null = null;
/** The newest cost of each option, from every delivery that wasn't undone. */
export function costsNow(): Map<string, { cost: number; since: string; supplier: string }> {
  const by = new Map<string, { cost: number; since: string; supplier: string }>();
  for (const d of (made ??= start()).deliveries) if (!d.undone_at)          // newest first
    for (const l of d.lines) if (l.item_pence !== null && !by.has(l.option)) by.set(l.option, { cost: l.item_pence, since: d.day, supplier: d.supplier });
  return by;
}
export function samplePurchasing(): Purchasing {
  const m = (made ??= start()), by = costsNow();
  return { ...m, costs: Object.fromEntries([...new Set([...Object.keys(m.costs), ...by.keys()])].map((o) => [o, { cost: by.get(o)?.cost ?? null, reorder: m.costs[o]?.reorder ?? null }])) };
}
function start(): Purchasing {
  const products = shelf().products, which = pretending(), none = which === "empty" || which === "one";
  const suppliers: Supplier[] = none ? [] : ["Example Wholesale", which === "worst" ? "Sample Home, Garden, Stationery and Seasonal Goods Wholesale of Great Britain Limited" : "Sample Trade Supplies"].map((name, i) => ({ id: `s${i}`, name, includes_vat: i === 1 }));
  const options = products.flatMap((p) => p.options.map((o) => ({ p, o }))).slice(0, none ? 0 : 6);
  return {
    suppliers, bought_from: none ? {} : Object.fromEntries(products.filter((_, i) => i % 3 < 2).map((p, i) => [p.id, `s${i % 2}`])),
    packs: options.map(({ o }) => ({ supplier: "s0", option: o.id, size: 6 })), costs: Object.fromEntries(options.map(({ o }, i) => [o.id, { cost: null, reorder: i % 2 ? 10 : null }])),
    count: options.length ? 2 : 0,
    deliveries: options.length ? [0, 1].map((n) => ({ id: `d${n}`, supplier: suppliers[n]!.name, day: addDays(londonToday(), -4 - n * 12), reference: n ? null : "EX-1001", includes_vat: n === 1, on_shelf: n === 1, saved_at: new Date().toISOString(), by: null, undone_at: null,
      lines: options.slice(n * 3, n * 3 + 3).map(({ p, o }, i): DeliveryLine => ({ option: o.id, title: nameOf(p, o), packs: 1 + i, pack_size: 6, pack_pence: 1230 + i * 360, vat: n ? 2000 : null, item_pence: 205 + i * 60, stock: n ? "on_shelf" : "added" })) })) : [],
  };
}
const supplierCalled = (m: Purchasing, name: string, vat: boolean | null): Supplier => {
  const n = name.trim().replace(/\s+/g, " "), had = m.suppliers.find((s) => s.name.toLowerCase() === n.toLowerCase());
  if (had) return had;
  const s: Supplier = { id: `s${m.suppliers.length}`, name: n, includes_vat: vat };
  m.suppliers = [...m.suppliers, s].sort((a, b) => a.name.localeCompare(b.name));
  return s;
};
const countedOn = (o: Option) => (o.counted ? londonToday(new Date(o.counted)) : "");
/** What a delivery does to an item's stock. A count made since the goods came already has them in it, so nothing is added to that. */
function stockSaid(d: Draft, o: Option): StockSaid {
  if (d.on_shelf) return "on_shelf";
  if (!o.tracked) return "not_tracked";
  if (o.onHand === null) return "not_counted";
  return countedOn(o) > d.day || (countedOn(o) === d.day && d.counted[o.id]) ? "counted_since" : "added";
}
/** Saved in the demo alone: stock goes up on the Stock page, and the costs on Pricing follow. */
export function bookDelivery(d: Draft, products: Product[]): Saved {
  const m = (made ??= start()), had = m.deliveries.find((x) => x.id === d.id);
  if (had) return said(had);          // sent twice, saved once
  const find = (id: string) => products.flatMap((p) => p.options.map((o) => ({ p, o }))).find((x) => x.o.id === id)!;
  const same = d.on_shelf ? [] : [...new Set(d.lines.map((l) => l.option))].filter((id) => { const { o } = find(id); return o.tracked && countedOn(o) === d.day && d.counted[id] === undefined; });
  if (same.length) throw new LoadError("counted on the day it came", true, "counted_that_day", JSON.stringify(same));
  const s = supplierCalled(m, d.supplier, d.includes_vat);
  const lines = d.lines.map((l): DeliveryLine => { const { p, o } = find(l.option), c = costOf(d, o)!; return { option: o.id, title: nameOf(p, o), packs: whole(l.packs)!, pack_size: whole(l.size)!, pack_pence: pence(l.price)!, vat: d.includes_vat ? l.vat ?? o.vat : null, item_pence: c.item, stock: stockSaid(d, o) }; });
  s.includes_vat = d.includes_vat;
  m.packs = [...m.packs.filter((x) => x.supplier !== s.id || !lines.some((l) => l.option === x.option)), ...lines.map((l) => ({ supplier: s.id, option: l.option, size: l.pack_size }))];
  m.bought_from = { ...Object.fromEntries(lines.map((l) => [find(l.option).p.id, s.id])), ...m.bought_from };
  m.deliveries = [{ id: d.id, supplier: s.name, day: d.day, reference: d.reference.trim() || null, includes_vat: d.includes_vat, on_shelf: d.on_shelf, saved_at: new Date().toISOString(), by: null, undone_at: null, lines }, ...m.deliveries]
    .sort((a, b) => b.day.localeCompare(a.day));
  m.count += 1;
  addStock(added(m.deliveries.find((x) => x.id === d.id)!, 1));
  return said(m.deliveries.find((x) => x.id === d.id)!);
}
/** What a delivery put into stock, or with -1 what undoing it takes off. */
function added(d: Delivery, way: 1 | -1) {
  const by = new Map<string, number>();
  for (const l of d.lines) if (l.stock === "added") by.set(l.option, (by.get(l.option) ?? 0) + way * l.packs * l.pack_size);
  return by;
}
function said(d: Delivery): Saved {
  const stock: Saved["stock"] = {};
  for (const [, l] of new Map(d.lines.map((x) => [x.option, x]))) stock[l.stock] = (stock[l.stock] ?? 0) + 1;
  return { id: d.id, undone: !!d.undone_at, items: d.lines.reduce((n, l) => n + l.packs * l.pack_size, 0), stock,
    kept: new Set(d.lines.filter((l) => l.item_pence !== null && made!.deliveries.some((x) => !x.undone_at && x.day > d.day && x.lines.some((y) => y.option === l.option && y.item_pence !== null))).map((l) => l.option)).size };
}
export function undoDelivery(id: string): Saved {
  const m = (made ??= start()), was = m.deliveries.find((d) => d.id === id)!;
  if (was.undone_at) return said(was);
  // a count made since the delivery was saved is what is really on the shelf, so it stands
  const since = new Set(shelf().products.flatMap((p) => p.options).filter((o) => o.counted && o.counted >= was.saved_at).map((o) => o.id));
  addStock(new Map([...added(was, -1)].filter(([o]) => !since.has(o))));
  m.deliveries = m.deliveries.map((d) => (d.id === id ? { ...d, undone_at: new Date().toISOString() } : d));
  return said(m.deliveries.find((d) => d.id === id)!);
}
export function setSupplier(product: string, name: string) {
  const m = (made ??= start()), s = name.trim() ? supplierCalled(m, name, null) : null, { [product]: _, ...rest } = m.bought_from;
  m.bought_from = s ? { ...rest, [product]: s.id } : rest;
  return { id: s?.id ?? null, name: s?.name ?? null };
}
