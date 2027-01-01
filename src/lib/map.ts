/** Where each place goes on the map, how big its circle or how tall its column is, and which ones a tap could have meant. The picture is components/PlaceMap.tsx. */
import { areaName, countryName, HOME, type Area, type Country } from "./location";

export type Point = [x: number, y: number];
export interface Pin { code: string; name: string; orders: number; pence: number; x: number; y: number; r: number; opens: boolean; /** The UK among the countries: it has a mark of its own, as nothing else would show beside its size. */ home?: boolean }
/** What part of the UK is in the picture: `k` times bigger, with `x, y` in the middle. */
export interface View { x: number; y: number; k: number }

export const readSpots = (text: string) => new Map<string, Point>(text.split("|").map((s) => { const [code, x, y] = s.split(" "); return [code!, [Number(x), Number(y)]]; }));

export const BIG = 85;
const SMALL = 20;
/** By area, as the eye reads a circle. Twelve orders or fewer never fill the largest, so a quiet month doesn't look busy. */
const radius = (n: number, most: number) => Math.max(SMALL, BIG * Math.sqrt(n / Math.max(12, most)));

/** One circle for each area, or for each named district of the open one. Biggest first, so a small one is never under it. */
export function pinsOf(areas: Area[], spots: Map<string, Point>, open: string | null): Pin[] {
  const inside = areas.find((a) => a.area === open);
  const all = inside ? inside.districts.filter((d) => d.district).map((d) => ({ code: d.district!, name: d.district!, x: d, opens: false }))
    : areas.map((a) => ({ code: a.area, name: areaName(a.area), x: a, opens: a.districts.some((d) => d.district && d.now.orders > 0 && spots.has(d.district)) }));
  const most = Math.max(0, ...all.map((p) => p.x.now.orders));
  return all.flatMap((p) => { const at = spots.get(p.code); return at && p.x.now.orders > 0 ? [{ code: p.code, name: p.name, orders: p.x.now.orders, pence: p.x.now.sales_pence, x: at[0], y: at[1], r: radius(p.x.now.orders, most), opens: p.opens }] : []; })
    .sort((a, b) => b.orders - a.orders || b.pence - a.pence || a.code.localeCompare(b.code));
}

/** One circle for each country with orders. They are compared with each other, never with the UK. */
export function landsOf(countries: Country[], spots: Map<string, Point>): Pin[] {
  const all = countries.filter((c) => c.now.orders > 0 && spots.has(c.country)), most = Math.max(0, ...all.filter((c) => c.country !== HOME).map((c) => c.now.orders));
  return all.map((c): Pin => { const [x, y] = spots.get(c.country)!, home = c.country === HOME;
    return { code: c.country, name: countryName(c.country), orders: c.now.orders, pence: c.now.sales_pence, x, y, r: home ? 30 : radius(c.now.orders, most), opens: home, home }; })
    .sort((a, b) => Number(b.home) - Number(a.home) || b.orders - a.orders || b.pence - a.pence || a.code.localeCompare(b.code));
}

/** The whole UK, or close enough to an area for its districts to stand apart. */
export function viewOf(open: string | null, spots: Map<string, Point>, w: number, h: number): View {
  const ps = open ? [...spots].filter(([code]) => new RegExp(`^${open}\\d`).test(code)).map(([, p]) => p) : [];
  if (!ps.length) return { x: w / 2, y: h / 2, k: 1 };
  const xs = ps.map((p) => p[0]), ys = ps.map((p) => p[1]), wide = Math.max(...xs) - Math.min(...xs), tall = Math.max(...ys) - Math.min(...ys);
  return { x: (Math.max(...xs) + Math.min(...xs)) / 2, y: (Math.max(...ys) + Math.min(...ys)) / 2, k: Math.min(30, (w * 0.75) / Math.max(1, wide), (h * 0.6) / Math.max(1, tall)) };
}
export const place = (p: { x: number; y: number }, v: View, w: number, h: number): Point => [(p.x - v.x) * v.k + w / 2, (p.y - v.y) * v.k + h / 2];

/** In 3D the floor lies back, with no vanishing point: every column is drawn to the same scale, near or far. `SLAB` is how thick the land is. */
export const TILT = 0.64, SLAB = 18, COLUMN = 22;
const TALL = 780;
export const lieBack = ([x, y]: Point, h: number): Point => [x, h * (1 - TILT) - SLAB + y * TILT];
/** Twice the orders, twice as tall. Only the very smallest are raised, enough to be seen and pressed. */
export const tallness = (n: number, most: number, tall = TALL) => Math.max(30, (tall * n) / Math.max(12, most));
/** As tall as a column may be in a picture this high, and still be in it. */
export const roomFor = (h: number) => Math.min(TALL, h * (1 - TILT));

/** The first line of the picture worth showing: in 3D there is empty sky above Shetland unless a column reaches into it. */
export const skyline = (marks: { at: Point; tall?: number }[], h: number) => Math.max(0, Math.min(lieBack([0, 0], h)[1], ...marks.map((m) => m.at[1] - (m.tall ?? 0) - COLUMN)) - 20);

/** A mark on the picture: a circle of `r`, or a column of that width going up `tall` from `at`. */
export interface Mark { pin: Pin; at: Point; r?: number; tall?: number; /** a ring on the ground in 3D */ lies?: boolean }
/** The marks a tap could have meant. First the one seen on top there (the last drawn), or the nearest edge; then the closest others, as London's lie on each other. */
export function nearest(marks: Mark[], tap: Point, reach: number): Pin[] {
  const found = marks.map(({ pin, at, r = pin.r, tall = 0, lies }, i) => {
    const across = at[0] - tap[0], up = Math.min(Math.max(tap[1], at[1] - tall), at[1]);        // the point of the column level with the tap
    return { pin, i, centre: Math.hypot(across, at[1] - tap[1]), away: Math.max(0, Math.hypot(across, (up - tap[1]) / (tall || lies ? TILT : 1)) - r) };      // a column's ends are drawn lying back
  })
    .filter((p) => p.away <= reach).sort((a, b) => a.away - b.away || b.i - a.i);
  const [first, ...others] = found;
  return first ? [first, ...others.sort((a, b) => a.centre - b.centre).slice(0, 4)].map((p) => p.pin) : [];
}
