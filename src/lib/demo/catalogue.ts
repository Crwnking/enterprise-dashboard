/** Made-up products, brands, prices and stock for a home, garden and stationery shop. None of them exists. */
import { withCategory, withVat, type Catalogue, type Counted, type Option, type Product, type VatChoice } from "../catalogue";
import { pretend } from "./choice";

const POTS = "Example Pots", HOMEWARE = "Sample Homeware", LIVING = "Example Living", CARDS = "Sample Cards";
type Sizes = [title: string, price: number | null][];
/** Name, brand, category, and a price or a price for each option. null = no price set. */
const PRODUCTS: [string, string, string, number | null | Sizes][] = [
  ["Glazed plant pot", POTS, "1120", [["Small", 450], ["Medium", 725], ["Large", 1195]]],
  ["Meadow flower seeds", POTS, "1110", 225],
  ["Peat-free potting mix, 10 litres", POTS, "1130", 640],
  ["Tulip bulbs, mixed, pack of 15", POTS, "1110", 575],
  ["Trailing ivy in a pot", POTS, "1140", 850],
  ["Hand trowel", HOMEWARE, "1410", [["Narrow", 875], ["Wide", 925]]],
  ["Bypass secateurs", HOMEWARE, "1410", 1850],
  ["Long-reach watering can, 7 litres", HOMEWARE, "1420", null],
  ["Garden hose, 15 metres", HOMEWARE, "1420", 2250],
  ["Gardening gloves", HOMEWARE, "1430", [["Small", 695], ["Medium", 695], ["Large", 745]]],
  ["Foam kneeler", HOMEWARE, "1430", 799],
  ["Hanging bird feeder", LIVING, "1710", 1125],
  ["Nest box", LIVING, "1710", 1650],
  ["Solar lantern", LIVING, "1720", [["Round", 1299], ["Square", 1399]]],
  ["Folding garden chair", LIVING, "1730", 3450],
  ["Speckled mug", LIVING, "2410", [["Cream", 850], ["Green", 850], ["Blue", 895]]],
  ["Espresso cup and saucer", LIVING, "2410", 975],
  ["Recycled glass tumbler", LIVING, "2420", 525],
  ["Water jug, 1 litre", LIVING, "2420", 1575],
  ["Linen table runner", LIVING, "2430", 1999],
  ["Cotton napkins, set of 4", LIVING, "2430", 1250],
  ["Wool throw", LIVING, "2710", [["Grey", 4200], ["Rust", 4200], ["Navy", 4450]]],
  ["Velvet cushion", LIVING, "2710", 2350],
  ["Bedside lamp", LIVING, "2720", 3299],
  ["Paper lampshade, 30 cm", LIVING, "2720", 1475],
  ["Oak photo frame", LIVING, "2730", [["10 x 15 cm", 850], ["13 x 18 cm", 1050], ["20 x 25 cm", 1550]]],
  ["Round wall mirror", LIVING, "2730", 3875],
  ["Seagrass basket", POTS, "3110", 1725],
  ["Folding crate", POTS, "3110", 999],
  ["Dish brush", POTS, "3120", 425],
  ["Cotton dusters, pack of 6", POTS, "3120", 550],
  ["Brass coat hook", HOMEWARE, "3130", 675],
  ["Dotted notebook, A5", CARDS, "4210", [["Black", 795], ["Red", 795], ["Forest", 850]]],
  ["Pocket sketchbook", CARDS, "4210", 550],
  ["Birthday card, hares", CARDS, "4220", 275],
  ["Thank you cards, pack of 8", CARDS, "4220", 625],
  ["Striped gift wrap, 3 metres", CARDS, "4230", 395],
  ["Rollerball pen", CARDS, "4610", [["Black", 325], ["Blue", 325]]],
  ["Drawing pencils, tin of 12", CARDS, "4610", 1099],
  ["Fountain pen ink, 30 ml", CARDS, "4620", 950],
  ["Cork desk tidy", CARDS, "4630", 1425],
  ["Undated weekly planner", CARDS, "4640", 1295],
  ["Pot of tea", "", "7310", 280],
  ["Elderflower fizz", "", "7320", 310],
  ["Soup of the day", "", "7330", 595],
  ["Wooden rail, new line", "", "0000", 1180],
  ["Assorted ribbon", "", "0000", 199],
];

/** Example rates only, so every kind of answer can be seen. They aren't advice on VAT. */
const NO_RATE = new Set(["7330", "0000"]), ZERO = new Set(["1110"]);

/** Numbers that start with 20 are kept for use inside a shop, so these belong to no real product. */
export function madeUpBarcode(n: number): string {
  const body = `20${String(n).padStart(10, "0")}`, sum = [...body].reduce((t, d, i) => t + Number(d) * (i % 2 ? 3 : 1), 0);
  return `${body}${(10 - (sum % 10)) % 10}`;
}

export function sampleCatalogue(): Catalogue {
  const products = PRODUCTS.map(([title, brand, category, prices], i): Product => ({
    id: `p${i}`, title, brand, category, image: null,
    options: (Array.isArray(prices) ? prices : [["", prices] as [string, number | null]]).map(([name, price], n): Option => ({
      id: `p${i}-${n}`, title: name, sku: `EX${100 + i}${n}`, price, tracked: !category.startsWith("73"), min: 3,
      vat: NO_RATE.has(category) ? null : ZERO.has(category) ? 0 : 2000,
      vatNote: NO_RATE.has(category) ? "Nobody has chosen a rate for this yet." : "An example rate, set by its category.",
      vatConfirmed: !NO_RATE.has(category) && i % 3 === 0,
      onHand: i === 9 && n === 2 ? null : (i * 5 + n * 3 + 2) % 12, barcodes: i % 4 === 1 ? [] : [madeUpBarcode(1000 + i * 10 + n)], sold: (i * 2 + n) % 5,
      counted: i % 3 && !(i === 9 && n === 2) && !category.startsWith("73") ? new Date(Date.now() - (5 + i) * 86_400_000).toISOString() : null,
    })),
  }));
  // two prices that are plainly wrong, for Pricing to find
  const like = products[28]!.options[0]!;
  products.push({ id: `p${products.length}`, title: "Seed tray", brand: POTS, category: "1120", image: null, options: [["Half size / pack of 4", 360], ["Half size / pack of 8", 680], ["Half size / pack of 16", 125_000], ["Full size / pack of 4", 0]].map(([title, price], n) => (
    { ...like, id: `p${products.length}-${n}`, title: title as string, sku: `EX${100 + products.length}${n}`, price: price as number, onHand: 6, sold: 0, barcodes: [], vatConfirmed: false })) });
  return { products, location: "demo", clashes: [{ id: 1, option: "p5-0", ours: 3, theirs: 7, channel: "website", at: new Date(Date.now() - 7_200_000).toISOString() }] };
}

// ───────── what is saved while the demo is open ─────────
let kept: Catalogue | null = null;
/** The demo's products as they are now. */
export const shelf = (): Catalogue => (kept ??= pretend().catalogue());
const change = (each: (o: Option) => Option) => { kept = { ...shelf(), products: shelf().products.map((p) => ({ ...p, options: p.options.map(each) })) }; };

export function saveCount(option: string, qty: number): Counted {
  const at = new Date().toISOString();
  change((o) => (o.id === option ? { ...o, onHand: qty, counted: at } : o));
  return { onHand: qty, setAside: 0, elsewhere: 0, at };
}
export function saveCategory(product: string, code: string): number {
  const loses = shelf().products.find((p) => p.id === product)?.options.filter((o) => !o.vatConfirmed && o.vat !== null).length ?? 0;
  kept = withCategory(shelf(), product, code);
  return loses;
}
export function confirmVat(items: VatChoice[]) { kept = withVat(shelf(), items); }
/** Goods that came, or went back when a delivery is undone: how many to add, by option. */
export const addStock = (by: Map<string, number>) => change((o) => (by.has(o.id) && o.onHand !== null ? { ...o, onHand: Math.max(0, o.onHand + by.get(o.id)!) } : o));
