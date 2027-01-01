/**
 * Makes src/lib/worldData.ts: every country's outline, and one point for each. Run by hand, not in the build:
 *   node scripts/build-world.mjs "<folder with ne_50m_admin_0_countries.shp and .dbf>"
 * Natural Earth 1:50m, public domain: see NOTICE.md. Drawn as Equal Earth, so no country looks bigger than it is. y downwards.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const dir = process.argv[2];
if (!dir) throw new Error("Give the folder.");
const shp = readFileSync(join(dir, "ne_50m_admin_0_countries.shp")), dbf = readFileSync(join(dir, "ne_50m_admin_0_countries.dbf"));

// --- the table: one row for each country, in the same order as the shapes
const rows = dbf.readUInt32LE(4), head = dbf.readUInt16LE(8), long = dbf.readUInt16LE(10), fields = {};
for (let p = 32, from = 1; dbf[p] !== 0x0d; p += 32) { const name = dbf.toString("latin1", p, p + 11).replace(/\0.*/s, ""); fields[name] = [from, dbf[p + 16]]; from += dbf[p + 16]; }
const cell = (row, name) => { const [from, n] = fields[name], at = head + row * long + from; return dbf.toString("utf8", at, at + n).replace(/\0/g, "").trim(); };

// --- Equal Earth (Savric, Patterson and Jenny, 2018), cut off below the tip of South America
const W = 24_000, A = [1.340264, -0.081106, 0.000893, 0.003796], M = Math.sqrt(3) / 2;
const flat = (lon, lat) => {
  const t = Math.asin(M * Math.sin((lat * Math.PI) / 180)), t2 = t * t, t6 = t2 ** 3;
  return [((lon * Math.PI) / 180) * Math.cos(t) / (M * (A[0] + 3 * A[1] * t2 + t6 * (7 * A[2] + 9 * A[3] * t2))), t * (A[0] + A[1] * t2 + t6 * (A[2] + A[3] * t2))];
};
const k = W / (2 * flat(180, 0)[0]), NORTH = flat(0, 84)[1], H = Math.round((NORTH - flat(0, -57)[1]) * k);
const at = (lon, lat) => { const [x, y] = flat(lon, lat); return [Math.round(x * k + W / 2), Math.round((NORTH - y) * k)]; };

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

const spots = [], lands = [], shared = []; let points = 0, row = 0, uk = "";
for (let p = 100; p < shp.length; row++) {
  const words = shp.readInt32BE(p + 4), s = p + 8; p = s + words * 2;
  const code = cell(row, "ISO_A2_EH"), name = cell(row, "NAME");
  if (name === "Antarctica") continue;
  if (shp.readInt32LE(s) !== 5) throw new Error(`${name}: not a shape`);
  const parts = shp.readInt32LE(s + 36), all = shp.readInt32LE(s + 40), first = s + 44 + parts * 4, rings = [];
  for (let i = 0; i < parts; i++) {
    const from = shp.readInt32LE(s + 44 + i * 4), to = i + 1 < parts ? shp.readInt32LE(s + 48 + i * 4) : all, ring = [];
    for (let j = from; j < to; j++) ring.push([shp.readDoubleLE(first + j * 16), shp.readDoubleLE(first + j * 16 + 8)]);
    rings.push(ring);
  }
  const drawn = rings.map((r) => ({ r, ps: r.map(([lon, lat]) => at(lon, lat)) })).sort((a, b) => size(b.ps) - size(a.ps));
  if (/^[A-Z]{2}$/.test(code)) {
    const big = size(drawn[0].ps), twin = spots.findIndex(([c]) => c === code);                             // Australia's far islands have its code: the largest land has the point
    if (twin >= 0) shared.push(name, spots[twin][2]);
    if (twin < 0 || spots[twin][3] < big) spots.splice(twin < 0 ? spots.length : twin, 1, [code, at(Number(cell(row, "LABEL_X")), Number(cell(row, "LABEL_Y"))), name, big]);
  }
  let path = "";
  for (const [i, { r, ps }] of drawn.entries()) {
    const near = r.some(([lon, lat]) => lon > -25 && lon < 45 && lat > 34 && lat < 72);                    // Europe is also shown close up
    if (i && size(ps) < (near ? 500 : 4000)) continue;                                                      // each country keeps its largest piece
    const line = thin(ps, Math.min(near ? 7 : 22, Math.sqrt(size(ps)) / 6)).filter((q, j, a) => !j || q[0] !== a[j - 1][0] || q[1] !== a[j - 1][1]);
    if (line.length < 4) continue;
    points += line.length; path += `M${line[0].join(" ")}l${line.slice(1).map(([x, y], j) => `${x - line[j][0]} ${y - line[j][1]}`).join(" ")}z`.replace(/ -/g, "-");
  }
  if (code === "GB") uk = path; else lands.push(path);
}
// Places with a code of their own that the source draws as part of another country, or not at all: longitude, latitude.
for (const [code, lon, lat] of [["BQ", -68.25, 12.18], ["CC", 96.83, -12.17], ["CX", 105.63, -10.48], ["GF", -53.1, 3.93], ["GI", -5.35, 36.14], ["GP", -61.55, 16.25], ["MQ", -61.02, 14.64], ["RE", 55.53, -21.12], ["SJ", 15.65, 78.22], ["TK", -171.85, -9.2], ["YT", 45.17, -12.83]])
  if (!spots.some(([c]) => c === code)) spots.push([code, at(lon, lat)]);
if (row !== rows || !uk || spots.length < 200 || new Set(spots.map((s) => s[0])).size !== spots.length) throw new Error(`Something is missing: ${row} of ${rows} countries, ${spots.length} points.`);
// What is shown as Europe: far enough for Iceland, Portugal, Cyprus and the north of Finland.
const far = [[-24, 65], [-10, 37], [34, 34.5], [31, 71]].map((p) => at(...p)), edge = [Math.min(...far.map((p) => p[0])), Math.min(...far.map((p) => p[1])), Math.max(...far.map((p) => p[0])), Math.max(...far.map((p) => p[1]))];
writeFileSync(new URL("../src/lib/worldData.ts", import.meta.url), `/** Made by scripts/build-world.mjs. Don't edit. Source: NOTICE.md. Points are "code x y". */
export const WIDTH = ${W}, HEIGHT = ${H};
export const EUROPE = [${edge.join(", ")}] as const;
export const LAND = "${lands.join("")}${uk}";
export const SPOTS = "${spots.sort(([a], [b]) => (a < b ? -1 : 1)).map(([c, q]) => `${c} ${q.join(" ")}`).join("|")}";
`);
console.log(`${rows} countries, ${spots.length} with a code, outline ${points} points, picture ${W} by ${H}; one code: ${shared.join(", ")}`);
