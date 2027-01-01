/** Made-up places for the made-up online orders. */
import { addDays } from "../home";
import { AREAS, type Ask, type Both, type Figures, type LocationPage, type Place, type Sold, type Went } from "../location";
import { pretending } from "./choice";
import { rng, sampleDay } from "./home";

/** A long list of countries, for the worst case. */
const EVERYWHERE = "AE AR AT AU BE BG BR CA CH CL CN CO CY CZ DE DK EE EG ES FI FR GR HK HR HU ID IE IL IN IS IT JP KE KR LT LU LV MA MT MX MY NG NL NO NZ PE PH PL PT QA RO SA SE SG SI SK TH TR TW UA US UY VN ZA".split(" ");

const none = (): Figures => ({ orders: 0, sales_pence: 0, delivery_pence: 0, free: 0 }), both = (): Both => ({ now: none(), before: none() });
/** Big cities all over the UK, each as likely as the next. */
const CITIES = ["M1", "M20", "B1", "B15", "LS1", "LS6", "L1", "L18", "G1", "G12", "EH1", "EH3", "S1", "S10", "BS1", "BS8", "CF10", "CF24", "NE1", "NE2", "NG1", "NG7", "LE1", "LE2", "BT1", "BT9", "AB10", "AB24", "PL1", "PL4", "NR1", "NR2", "E8", "SE1", "N1", "W1T"];
/** The first ones come up most, so the circles differ in size. */
const ABROAD = ["US", "DE", "CA", "FR", "AU", "ES", "JP", "SE", "IT", "NZ", "NL", "IE"];

export function samplePlaces(ask: Ask): LocationPage {
  const which = pretending(), worst = which === "worst", places = worst ? AREAS.flatMap((a) => (a === "M" ? Array.from({ length: 20 }, (_, i) => `M${i + 1}`) : [`${a}1`, `${a}99`])) : CITIES, abroadTo = worst ? EVERYWHERE : ABROAD;
  const all = both(), areas = new Map<string, { sum: Both; of: Map<string, Both> }>(), other = new Map<Went, Both>(), lands = new Map<string | null, Both>();
  const put = (when: "now" | "before", went: Went | "uk", district: string, pence: number, delivery: number, abroad = "US") => {
    const land = went === "outside" ? abroad : went === "uk" || went === "unreadable" ? "GB" : null, there = lands.get(land) ?? both();
    lands.set(land, there); const into = [all, there];
    if (went === "uk") {
      const code = /^[A-Z]+/.exec(district)![0], area = areas.get(code) ?? { sum: both(), of: new Map<string, Both>() }, one = area.of.get(district) ?? both();
      areas.set(code, area); area.of.set(district, one); into.push(area.sum, one);
    } else { const o = other.get(went) ?? both(); other.set(went, o); into.push(o); }
    for (const x of into) { x[when].orders++; x[when].sales_pence += pence; x[when].delivery_pence += delivery; if (!delivery && went !== "none") x[when].free++; }
  };
  const over = (when: "now" | "before", from: string, to: string) => {
    for (let day = from; day <= to; day = addDays(day, 1)) {
      const { orders, sales } = sampleDay(day).online, r = rng(Number(day.replace(/-/g, "")) + 53);
      for (let i = 0; i < orders; i++) {
        const w = r(), went = w < (worst ? 0.5 : 0.07) ? "outside" : w < (worst ? 0.52 : 0.1) ? "none" : w < (worst ? 0.53 : 0.11) ? "unreadable" : "uk";
        put(when, went, places[Math.floor(r() * places.length)]!, Math.round(sales / orders) * (worst ? (i === 3 ? -90 : 700) : 1), went === "none" || r() < 0.15 ? 0 : went === "outside" ? 1150 : 420, abroadTo[Math.floor(r() ** 2 * abroadTo.length)]!);
      }
    }
  };
  if (which === "one") put("now", "uk", "M1", 425, 0);
  else if (which !== "empty") {
    over("now", ask.from, ask.last);
    if (ask.by !== "all") over("before", ask.beforeFrom, ask.beforeTo);
  }
  const add = (to: Figures, x: Figures) => { for (const k of Object.keys(to) as (keyof Figures)[]) to[k] += x[k]; }, rank = (a: Both, b: Both) => b.now.orders - a.now.orders || b.now.sales_pence - a.now.sales_pence;
  return {
    from: ask.from, to: ask.last, last_day: ask.last, before_from: ask.beforeFrom, before_to: ask.beforeTo, until: null,
    ...all, comparable: all.now.orders > 0 && all.before.orders > 0,
    areas: [...areas].map(([area, { sum, of }]) => {
      const rest = both(), named = [...of].filter(([, x]) => Math.max(x.now.orders, x.before.orders) >= 3 || (add(rest.now, x.now), add(rest.before, x.before), false)).map(([district, x]) => ({ district: district as string | null, ...x })).sort(rank);
      return { area, ...sum, districts: rest.now.orders || rest.before.orders ? [...named, { district: null, ...rest }] : named };
    }).sort(rank),
    elsewhere: [...other].map(([went, x]) => ({ went, ...x })).sort(rank),
    countries: [...lands].flatMap(([country, x]) => (country ? [{ country, ...x }] : [])).sort(rank), no_country: lands.get(null) ?? null, countries_comparable: all.now.orders > 0 && all.before.orders > 0,
  };
}

/** Made-up items, different for each place. */
export function sampleSold(place: Place): Sold {
  const code = "area" in place ? place.area : place.country, worst = pretending() === "worst", r = rng([...code].reduce((n, c) => n * 31 + c.charCodeAt(0), 7));
  const names = ["Speckled mug, green", "Dotted notebook, A5, black", "Glazed plant pot, small", "Birthday card, hares", "Hand trowel, narrow", "Cork desk tidy", "Solar lantern, round", "Velvet cushion", "Meadow flower seeds", "Brass coat hook", "Striped gift wrap, 3 metres", "Cotton napkins, set of 4"];
  const items = names.map((name) => { const units = 1 + Math.floor(r() * (worst ? 9000 : 12)); return { title: worst ? `${name}, with a very long name that a supplier wrote, colour and size included` : name, units, sales_pence: units * (150 + Math.floor(r() * 900)), orders: units }; });
  return { few: false, items: items.sort((a, b) => b.sales_pence - a.sales_pence).slice(0, 10), different_items: names.length, unnamed_pence: 0 };
}
