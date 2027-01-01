/**
 * Makes src/lib/mapData.ts: the UK's outline, and one real point for each postcode area and district. Run by hand, not in the build:
 *   node scripts/build-map.mjs "<Code-Point Open folder>/Data/CSV" "<ONS countries, grid 27700>.geojson"
 * Both sources are free and named in NOTICE.md. Units in the file are 500 m from the south west corner of the picture, y downwards.
 */
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const [csv, outline] = process.argv.slice(2);
if (!csv || !outline) throw new Error("Give the CSV folder and the outline file.");
const UNIT = 500, WEST = -10_000, NORTH = 1_225_000, W = 1350, H = 2450;
const at = (e, n) => [Math.round((e - WEST) / UNIT), Math.round((NORTH - n) / UNIT)];

// --- places: the postcode nearest the middle of all the others, so the point is on land and somewhere people live
const areas = new Map(), districts = new Map();
let rows = 0, skipped = 0;
for (const file of readdirSync(csv).filter((f) => f.endsWith(".csv")).sort()) for (const line of readFileSync(join(csv, file), "utf8").split("\n")) {
  const m = /^"([A-Z]{1,2}\d[A-Z\d]?)\s*\d[A-Z]{2}",(\d+),(\d+),(\d+),/.exec(line);
  if (!m) { if (line.trim()) throw new Error(`${file}: can't read ${line.slice(0, 40)}`); continue; }
  rows++;
  const e = Number(m[3]), n = Number(m[4]);
  if (m[2] === "90" || !e || !n) { skipped++; continue; }              // no position known
  for (const [into, key] of [[areas, /^[A-Z]+/.exec(m[1])[0]], [districts, m[1]]]) (into.get(key) ?? into.set(key, []).get(key)).push(e, n);
}
const middle = (xs) => {
  let e = 0, n = 0; const count = xs.length / 2;
  for (let i = 0; i < xs.length; i += 2) { e += xs[i]; n += xs[i + 1]; }
  e /= count; n /= count;
  let best = 0, far = Infinity;
  for (let i = 0; i < xs.length; i += 2) { const d = (xs[i] - e) ** 2 + (xs[i + 1] - n) ** 2; if (d < far) { far = d; best = i; } }
  return [xs[best], xs[best + 1]];
};
const points500 = (map) => [...map].sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, xs]) => [k, middle(xs)]);
const areaAt = points500(areas), districtAt = points500(districts), listed = (all) => all.map(([k, p]) => `${k} ${at(...p).join(" ")}`);

// --- outline: Douglas-Peucker to about 1 km, without the smallest islands that hold no district
const thin = (ps, tol) => {
  const keep = new Uint8Array(ps.length); keep[0] = keep[ps.length - 1] = 1;
  const todo = [[0, ps.length - 1]];
  while (todo.length) {
    const [a, b] = todo.pop(), [ax, ay] = ps[a], dx = ps[b][0] - ax, dy = ps[b][1] - ay, len = Math.hypot(dx, dy);
    let far = 0, which = -1;
    for (let i = a + 1; i < b; i++) { const d = len ? Math.abs(dy * (ps[i][0] - ax) - dx * (ps[i][1] - ay)) / len : Math.hypot(ps[i][0] - ax, ps[i][1] - ay); if (d > far) { far = d; which = i; } }
    if (far > tol) { keep[which] = 1; todo.push([a, which], [which, b]); }
  }
  return ps.filter((_, i) => keep[i]);
};
const size = (ps) => Math.abs(ps.reduce((s, [x, y], i) => { const [u, v] = ps[(i + 1) % ps.length]; return s + x * v - u * y; }, 0) / 2);
const holds = (ps, [x, y]) => ps.reduce((yes, [ax, ay], i) => { const [bx, by] = ps[(i + 1) % ps.length]; return (ay > y) !== (by > y) && x < ((bx - ax) * (y - ay)) / (by - ay) + ax ? !yes : yes; }, false);
let land = "", points = 0, ni = null;
for (const f of JSON.parse(readFileSync(outline, "utf8")).features) {
  const polys = f.geometry.type === "MultiPolygon" ? f.geometry.coordinates : [f.geometry.coordinates];
  if (f.properties.CTRY25CD === "N92000002") {
    const big = polys.map((p) => p[0]).sort((a, b) => size(b) - size(a))[0];
    ni = at(big.reduce((s, p) => s + p[0], 0) / big.length, big.reduce((s, p) => s + p[1], 0) / big.length);
  }
  for (const [ring] of polys) {
    if (size(ring) < 6e6 && !districtAt.some(([, p]) => holds(ring, p))) continue;
    const ps = thin(ring, Math.min(900, Math.sqrt(size(ring)) / 6)).map(([e, n]) => at(e, n)).filter((p, i, all) => !i || p[0] !== all[i - 1][0] || p[1] !== all[i - 1][1]);
    if (ps.length < 4) continue;
    points += ps.length; land += `M${ps[0].join(" ")}l${ps.slice(1).map(([x, y], i) => `${x - ps[i][0]} ${y - ps[i][1]}`).join(" ")}z`.replace(/ -/g, "-");
  }
}
if (!ni || areas.size !== 120) throw new Error(`Expected 120 areas and Northern Ireland, found ${areas.size}.`);
// Its postcodes aren't in the file, and have terms of their own: one point, in the middle.
const spots = [...listed(areaAt), `BT ${ni.join(" ")}`, ...listed(districtAt)];
writeFileSync(new URL("../src/lib/mapData.ts", import.meta.url), `/** Made by scripts/build-map.mjs. Don't edit. Sources and credit: NOTICE.md. Points are "code x y". */
export const WIDTH = ${W}, HEIGHT = ${H};
export const LAND = "${land}";
export const SPOTS = "${spots.join("|")}";
`);
console.log(`${rows} postcodes, ${skipped} without a position; ${areas.size + 1} areas, ${districts.size} districts; outline ${points} points`);
