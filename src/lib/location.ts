/**
 * The Location page: where online orders went, by postcode area (M) and district (M1). What the page shows lives in its
 * address, as on Sales.
 */
import { readWithCopy, type Result } from "./copies";
import { addDays, londonToday } from "./home";
import { daysBetween, FIRST_DAY } from "./sales";
import { source } from "./source";

export type Span = "12m" | "year" | "all" | "dates";
export interface Ask { by: Span; from: string; last: string; beforeFrom: string; beforeTo: string }

/** `free`: delivered without a charge. A collection isn't one of them. */
export interface Figures { orders: number; sales_pence: number; delivery_pence: number; free: number }
export interface Both { now: Figures; before: Figures }
/** `district` is null for the rest of the area: each of those had fewer than 3 orders, so it isn't named. */
export interface District extends Both { district: string | null }
export interface Area extends Both { area: string; districts: District[] }
/** `country` is two letters, GB for the UK. */
export interface Country extends Both { country: string }
export type Went = "outside" | "none" | "unreadable" | "unknown";
export interface LocationPage extends Both {
  from: string; to: string; last_day: string; before_from: string; before_to: string; until: string | null;
  /** enough orders of both times have a place, so more orders somewhere means more orders */
  comparable: boolean;
  areas: Area[]; elsewhere: (Both & { went: Went })[];
  /** By country, and the orders without one. Left out when the source doesn't know countries: the page is then the UK's alone. */
  countries?: Country[]; no_country?: Both | null; countries_comparable?: boolean;
}
export type LocationResult = Result<LocationPage>;

const yearBefore = (iso: string) => `${Number(iso.slice(0, 4)) - 1}${iso.slice(4) === "-02-29" ? "-02-28" : iso.slice(4)}`;
const isDay = (v: string | null): v is string => !!v && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)) && new Date(v).toISOString().slice(0, 10) === v;

/** Reads the address. Anything missing or impossible in it falls back to the last 12 months. */
export function askOf(p: URLSearchParams, today = londonToday()): Ask {
  const by = p.get("by"), a = p.get("from"), b = p.get("to");
  if (by === "dates" && isDay(a) && isDay(b) && a >= FIRST_DAY && a <= b && b <= today) return { by, from: a, last: b, beforeFrom: addDays(a, -daysBetween(a, b) - 1), beforeTo: addDays(a, -1) };
  if (by === "year") return { by, from: `${today.slice(0, 4)}-01-01`, last: today, beforeFrom: `${Number(today.slice(0, 4)) - 1}-01-01`, beforeTo: yearBefore(today) };
  // everything on record has nothing before it
  if (by === "all") return { by, from: FIRST_DAY, last: today, beforeFrom: addDays(FIRST_DAY, -365), beforeTo: addDays(FIRST_DAY, -1) };
  const ago = yearBefore(today), from = addDays(ago, 1);
  return { by: "12m", from, last: today, beforeFrom: yearBefore(from), beforeTo: ago };
}

/** The town each area is named after, or the part of the country, as people know it. */
const NAMES: Record<string, string> = Object.fromEntries((
  "AB Aberdeen|AL St Albans|B Birmingham|BA Bath|BB Blackburn|BD Bradford|BF Forces post|BH Bournemouth|BL Bolton|BN Brighton|BR Bromley|BS Bristol|BT Northern Ireland|CA Carlisle|CB Cambridge|CF Cardiff|" +
  "CH Chester|CM Chelmsford|CO Colchester|CR Croydon|CT Canterbury|CV Coventry|CW Crewe|DA Dartford|DD Dundee|DE Derby|DG Dumfries|DH Durham|DL Darlington|DN Doncaster|DT Dorchester|DY Dudley|" +
  "E East London|EC Central London, east|EH Edinburgh|EN Enfield|EX Exeter|FK Falkirk|FY Blackpool|G Glasgow|GL Gloucester|GU Guildford|HA Harrow|HD Huddersfield|HG Harrogate|HP Hemel Hempstead|" +
  "HR Hereford|HS Outer Hebrides|HU Hull|HX Halifax|IG Ilford|IP Ipswich|IV Inverness|KA Kilmarnock|KT Kingston upon Thames|KW Orkney and Caithness|KY Kirkcaldy|L Liverpool|LA Lancaster|" +
  "LD Llandrindod Wells|LE Leicester|LL Llandudno|LN Lincoln|LS Leeds|LU Luton|M Manchester|ME Rochester|MK Milton Keynes|ML Motherwell|N North London|NE Newcastle|NG Nottingham|NN Northampton|" +
  "NP Newport|NR Norwich|NW North west London|OL Oldham|OX Oxford|PA Paisley|PE Peterborough|PH Perth|PL Plymouth|PO Portsmouth|PR Preston|RG Reading|RH Redhill|RM Romford|S Sheffield|SA Swansea|" +
  "SE South east London|SG Stevenage|SK Stockport|SL Slough|SM Sutton|SN Swindon|SO Southampton|SP Salisbury|SR Sunderland|SS Southend|ST Stoke-on-Trent|SW South west London|SY Shrewsbury|" +
  "TA Taunton|TD Galashiels|TF Telford|TN Tonbridge|TQ Torquay|TR Truro|TS Middlesbrough|TW Twickenham|UB Southall|W West London|WA Warrington|WC Central London, west|WD Watford|WF Wakefield|" +
  "WN Wigan|WR Worcester|WS Walsall|WV Wolverhampton|YO York|ZE Shetland").split("|").map((x) => { const i = x.indexOf(" "); return [x.slice(0, i), x.slice(i + 1)]; }));
export const AREAS = Object.keys(NAMES);
/** "M, Manchester". The code alone for one that is new. */
export const areaName = (code: string) => (NAMES[code] ? `${code}, ${NAMES[code]}` : code);
export const HOME = "GB";
const REGIONS = new Intl.DisplayNames("en-GB", { type: "region", fallback: "none" });
/** "France". The code alone for one that is new. */
export const countryName = (code: string) => { try { return REGIONS.of(code) ?? code; } catch { return code; } };
/** Orders that did have an address, but whose country was never told. A collection has none to tell. */
export const countryMissing = (d: LocationPage) => Math.max(0, (d.no_country?.now.orders ?? 0) - (d.elsewhere.find((e) => e.went === "none")?.now.orders ?? 0));
/** Orders sent abroad, and their share of all online sales in this time. */
export function abroad(d: LocationPage) {
  const away = (d.countries ?? []).filter((c) => c.country !== HOME && c.now.orders > 0), pence = away.reduce((n, c) => n + c.now.sales_pence, 0);
  return { countries: away.length, orders: away.reduce((n, c) => n + c.now.orders, 0), pence, share: pence > 0 && d.now.sales_pence >= pence ? pence / d.now.sales_pence : null };
}
export const WENT: Record<Went, string> = { outside: "Outside the UK", none: "No address, such as a collection", unreadable: "Postcode couldn't be read", unknown: "No postcode on record" };

/** Orders whose place is known: the UK's areas. */
export const onMap = (d: LocationPage) => d.areas.reduce((n, a) => n + a.now.orders, 0);

export interface Mover { code: string; name: string; now: number; before: number }
/**
 * Places with clearly more or fewer orders. Under 5 orders, or a change under 3, is chance. A district is named rather than its
 * area; the area only when none of its districts moved by itself.
 */
export function movers(d: LocationPage): { more: Mover[]; fewer: Mover[] } {
  if (!d.comparable) return { more: [], fewer: [] };
  const moved = (x: Both) => Math.max(x.now.orders, x.before.orders) >= 5 && Math.abs(x.now.orders - x.before.orders) >= 3, out: Mover[] = [];
  const add = (code: string, name: string, x: Both) => out.push({ code, name, now: x.now.orders, before: x.before.orders });
  for (const a of d.areas) {
    const inside = a.districts.filter((x) => x.district && moved(x));
    for (const x of inside) add(x.district!, NAMES[a.area] ? `${x.district}, ${NAMES[a.area]} area` : x.district!, x);
    if (!inside.length && moved(a)) add(a.area, areaName(a.area), a);
  }
  const by = (way: 1 | -1) => out.filter((m) => (m.now - m.before) * way > 0).sort((x, y) => (y.now - y.before - x.now + x.before) * way || x.code.localeCompare(y.code)).slice(0, 5);
  return { more: by(1), fewer: by(-1) };
}

/** Areas that fit what was typed: "m1", "M", "manchester". A district finds its own area, opened. */
export function matching(areas: Area[], typed: string): Area[] {
  const want = typed.trim().toUpperCase().replace(/\s+/g, " ");
  if (!want) return areas;
  // a whole postcode finds its district; what is typed goes no further than this box
  const code = /^([A-Z]{1,2}\d[A-Z\d]?) ?\d[A-Z]{2}$/.exec(want)?.[1] ?? want;
  if (/\d/.test(code)) return areas.filter((a) => a.area === /^[A-Z]+/.exec(code)?.[0]);
  const exact = areas.filter((a) => a.area === code);
  return exact.length ? exact : areas.filter((a) => areaName(a.area).toUpperCase().includes(want));
}

/**
 * What to say when nothing fits. Only one name is known for each area, so a town that isn't it (Salford is in M) may well have
 * orders: "none from there" is said only of an area that is certain, and never while some orders have no place on record.
 */
export function notFound(typed: string, missing: boolean): string {
  const want = typed.trim().toUpperCase(), code = /^([A-Z]{1,2})\d/.exec(want)?.[1] ?? AREAS.find((a) => a === want || NAMES[a]!.toUpperCase() === want);
  if (!code) return "Towns can't all be found by name. Type the first part of the postcode, like M1.";
  return `No orders on record from ${areaName(code)}, in this time.${missing ? " Some orders have no place on record." : ""}`;
}

/** What one area or one country bought: the 10 items that sold most. `few`: under 3 orders, so nothing is listed. */
export interface Sold { few: boolean; items: { title: string; units: number; sales_pence: number; orders: number }[]; different_items?: number; unnamed_pence?: number }
export type Place = { area: string } | { country: string };
export const loadSold = (ask: Ask, place: Place): Promise<Sold> => source.soldTo(ask, place);

const keyOf = (a: Ask) => [a.from, a.last, a.beforeFrom, a.beforeTo].join();
export const loadPlaces = (ask: Ask): Promise<LocationResult> => readWithCopy("places", keyOf(ask), () => source.places(ask));
