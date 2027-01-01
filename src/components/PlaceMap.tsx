import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { money, plural } from "../lib/format";
import { areaName, HOME, type Area, type Country } from "../lib/location";
import { BIG, COLUMN, landsOf, lieBack, nearest, pinsOf, place, readSpots, roomFor, skyline, SLAB, tallness, TILT, viewOf, type Mark, type Pin, type Point, type View } from "../lib/map";
import { Icon } from "./Icon";

type Data = { WIDTH: number; HEIGHT: number; LAND: string; EUROPE?: readonly [number, number, number, number]; spots: Map<string, Point> };
export type Scene = "world" | "europe" | "uk";
const SCENES: [Scene, string][] = [["world", "World"], ["europe", "Europe"], ["uk", "UK"]], WHOLE: Record<Scene, string> = { world: "the world", europe: "Europe", uk: "the UK" };
/** Room round the countries for the largest circle, so none is cut off. */
const EDGE = BIG + 5;
/** How big the picture is, and which part of the outline it shows. The UK's own can go close up. */
function sceneOf(scene: Scene, data: Data, inside: string | null): { w: number; h: number; view: View } {
  if (scene === "uk") return { w: data.WIDTH, h: data.HEIGHT, view: viewOf(inside, data.spots, data.WIDTH, data.HEIGHT) };
  const [left, top, right, foot] = scene === "europe" && data.EUROPE ? data.EUROPE : [0, 0, data.WIDTH, data.HEIGHT], w = scene === "europe" ? 1350 : 1800, k = (w - 2 * EDGE) / (right - left);
  return { w, h: Math.round((foot - top) * k) + 2 * EDGE, view: { x: (left + right) / 2, y: (top + foot) / 2, k } };
}
const FINGER = 26;       // pixels around a tap that could have been meant

const KEEP = "enterprise-dashboard.map3d";       // on this device only: it is how the picture is drawn, not a setting
const kept = () => { try { return localStorage.getItem(KEEP) === "1"; } catch { return false; } };

function Column({ mark: { pin, at: [x, y], tall = 0 }, told }: { mark: Mark; told?: boolean }) {
  const deep = COLUMN * TILT, top = y - tall;
  return (
    <g className={told ? "column told" : "column"} data-code={told ? undefined : pin.code} style={{ transformOrigin: `${x}px ${y}px` }}>
      {told && <ellipse className="ring" cx={x} cy={y} rx={COLUMN + 18} ry={deep + 13} />}
      <path className="side" d={`M${x - COLUMN} ${top}V${y}A${COLUMN} ${deep} 0 0 0 ${x + COLUMN} ${y}V${top}z`} />
      <ellipse className="cap" cx={x} cy={top} rx={COLUMN} ry={deep} />
    </g>
  );
}

/** The world, Europe or the UK with a circle, or in 3D a column, for each place. Everything it shows is in the list beside it too, so nobody needs the map to get a figure. */
export function PlaceMap({ areas, countries = [] }: { areas: Area[]; countries?: Country[] }) {
  const abroad = countries.some((c) => c.country !== HOME && c.now.orders > 0), [wanted, setWanted] = useState<Scene>("world"), target: Scene = abroad ? wanted : "uk", [last, setLast] = useState<Scene>(target);
  const [both, setBoth] = useState<{ uk?: Data; world?: Data }>({}), has = (s: Scene) => (s === "uk" ? both.uk : both.world), [failed, setFailed] = useState(false);
  const [open, setOpen] = useState<string | null>(null), [picked, setPicked] = useState<string | null>(null), [near, setNear] = useState<string[]>([]), [over, setOver] = useState<string | null>(null);
  const [solid, setSolid] = useState(kept);
  const svg = useRef<SVGSVGElement>(null), box = useRef<HTMLDivElement>(null);
  // The picture before stays until the next one is here, so the keyboard keeps its place on it.
  const scene = has(target) || failed || !has(last) || (last !== "uk" && !abroad) ? target : last, uk = scene === "uk", data = has(scene) ?? null, loads = target === "uk";
  useEffect(() => {
    let here = true;
    setFailed(false);
    const load = () => (loads ? import("../lib/mapData") : import("../lib/worldData")).then((m) => { if (here) { setBoth((b) => ({ ...b, [loads ? "uk" : "world"]: { ...m, spots: readSpots(m.SPOTS) } })); setFailed(false); } }, () => { if (here) setFailed(true); });
    void load(); addEventListener("online", load);
    return () => { here = false; removeEventListener("online", load); };
  }, [loads]);
  const inside = uk && areas.some((a) => a.area === open) ? open : null;
  if (open && !inside) { setOpen(null); setPicked(null); setNear([]); }      // a refresh took the open area away
  const drawn = useMemo(() => {
    if (!data) return null;
    const { w, h, view } = sceneOf(scene, data, inside), spots = data.spots, room = roomFor(h), seen = ({ x, y, r }: Pin) => { const at = place({ x, y }, view, w, h); return at[0] >= r && at[0] <= w - r && at[1] >= r && at[1] <= h - r; };
    const all = uk ? pinsOf(areas, spots, inside) : landsOf(countries, spots).filter(seen), most = all.find((p) => !p.home)?.orders ?? 0;
    const pins = all.map((pin): Mark => { const at = place(pin, view, w, h); return solid ? { pin, at: lieBack(at, h), r: pin.home ? pin.r : COLUMN, tall: pin.home ? 0 : tallness(pin.orders, most, room), lies: pin.home } : { pin, at }; });
    // Drawn from the back to the front in 3D, so a near column stands before a far one. Flat keeps the smallest on top.
    return { w, h, view, pins, top: solid ? skyline(pins, h) : 0, stack: (solid ? [...pins].sort((a, b) => a.at[1] - b.at[1]) : [...pins]).sort((a, b) => Number(!!a.pin.home) - Number(!!b.pin.home)) };      // the UK's ring always on top
  }, [data, areas, countries, scene, uk, inside, solid]);
  const show = (to: Scene) => { setLast(scene); setWanted(to); setOpen(null); setPicked(null); setNear([]); setOver(null); };
  const scenes = abroad && <div className="seg small" role="group" aria-label="Part of the world">{SCENES.map(([is, name]) => <button key={is} aria-pressed={target === is} onClick={() => show(is)}>{name}</button>)}</div>;
  // The same buttons before and after it loads: new ones would lose a press, and the keyboard's place.
  const bar = (rest: ReactNode) => <figure className="map"><div className="map-bar">{scenes}</div>{rest}</figure>;
  if (failed && !data) return bar(<p className="empty">The map couldn't be loaded. The list has every figure.</p>);
  if (!data || !drawn) return bar(<div className="map-wait skeleton" aria-hidden="true" />);
  const { w, h, view, pins, stack, top } = drawn, home = pins.find((p) => p.pin.home), seen = h - top;
  const find = (code: string | null) => pins.find((p) => p.pin.code === code)?.pin, told = find(over) ?? find(picked), chosen = find(picked);
  const nearby = near.filter((code) => find(code));
  /** So that the circles and the list never seem to disagree. */
  const british = uk && !inside ? countries.find((c) => c.country === HOME)?.now.orders : undefined;      // every UK order, with a postcode or not
  const undrawn = (british !== undefined ? british : uk ? areas.reduce((n, a) => n + (!inside || a.area === inside ? a.now.orders : 0), 0) : countries.reduce((n, c) => n + c.now.orders, 0)) - pins.reduce((n, p) => n + p.pin.orders, 0);
  // The button that was pressed goes away, so the keyboard stays on the map.
  const go = (area: string | null) => { setOpen(area); setPicked(null); setNear([]); setOver(null); box.current?.focus({ preventScroll: true }); };
  const enter = (p: Pin) => { if (p.home) { show("uk"); box.current?.focus({ preventScroll: true }); } else go(p.code); };
  /** The screen's pixels as the picture's own units. */
  const reached = (e: PointerEvent, px: number) => {
    const at = svg.current!.getBoundingClientRect(), scale = Math.min(at.width / w, at.height / seen) || 1;
    return nearest(solid && chosen ? [...stack.filter((m) => m.pin !== chosen), ...stack.filter((m) => m.pin === chosen)] : stack, [      // the chosen column is drawn on top
      (e.clientX - at.left - (at.width - w * scale) / 2) / scale, (e.clientY - at.top - (at.height - seen * scale) / 2) / scale + top], px / scale);
  };
  const tap = (e: PointerEvent) => { const found = reached(e, FINGER); setOver(null); setPicked(found[0]?.code ?? null); setNear(found.length > 1 ? found.map((p) => p.code) : []); };
  const key = (e: KeyboardEvent) => {
    const i = pins.findIndex((p) => p.pin.code === picked), step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (step && pins.length) { e.preventDefault(); setNear([]); setOver(null); setPicked(pins[i < 0 ? 0 : (i + step + pins.length) % pins.length]!.pin.code); }
    else if (e.key === "Enter" && chosen?.opens && told === chosen) { e.preventDefault(); enter(chosen); }
    else if (e.key === "Escape" && inside) { e.preventDefault(); go(null); }
  };
  const turn = (to: boolean) => { setSolid(to); setNear([]); setOver(null); try { localStorage.setItem(KEEP, to ? "1" : "0"); } catch { /* storage full or blocked: it just won't remember */ } };
  /** Where the land goes, and in 3D its underside, a little lower. */
  const land = (down: number) => { const [x, y] = [w / 2 - view.x * view.k, h / 2 - view.y * view.k], to = solid ? lieBack([x, y], h) : [x, y]; return { transform: `matrix(${view.k}, 0, 0, ${view.k * (solid ? TILT : 1)}, ${to[0]}, ${to[1]! + down})` }; };
  const says = (p: Pin) => `${p.name}: ${plural(p.orders, "order")}, ${money(p.pence)}`;
  return (
    <figure className="map">
      <div className="map-bar">
        {scenes}
        <div className="seg small" role="group" aria-label="Map view"><button aria-pressed={!solid} onClick={() => turn(false)}>Flat</button><button aria-pressed={solid} onClick={() => turn(true)}>3D</button></div>
        {inside && <button className="btn small" onClick={() => go(null)}><Icon name="left" size={16} />Whole UK</button>}
      </div>
      <div ref={box} className="map-box" tabIndex={0} role="application" aria-label={`Map of ${inside ? areaName(inside) : WHOLE[scene]}. The arrow keys go through the places, most orders first.${inside ? " Escape goes back to the whole UK." : " Enter opens one."}`} onKeyDown={key}>
        <svg ref={svg} viewBox={`0 ${top} ${w} ${seen}`} style={solid || !uk ? { height: "auto", aspectRatio: `${w} / ${seen}` } : undefined} aria-hidden="true" onPointerUp={tap} onPointerLeave={() => setOver(null)}
          onPointerMove={(e) => { if (e.pointerType === "mouse") setOver(reached(e, 6)[0]?.code ?? null); }}>
          {solid && <path className="land under" d={data.LAND} style={land(uk ? SLAB : SLAB / 3)} />}
          <path className="land" d={data.LAND} style={land(0)} />
          {solid ? <g key={`3d ${scene} ${inside}`} className="columns">
            <defs><linearGradient id="map-side"><stop offset="0" /><stop offset="0.35" /><stop offset="1" /></linearGradient></defs>
            {stack.filter((m) => m !== home).map((m) => <Column key={m.pin.code} mark={m} />)}
            {told && !told.home && <Column mark={stack.find((m) => m.pin === told)!} told />}
            {home && <ellipse className={told?.home ? "home told" : "home"} data-code={HOME} cx={home.at[0]} cy={home.at[1]} rx={home.pin.r} ry={home.pin.r * TILT} />}
          </g> : <g key={inside ?? scene} className="pins">
            {stack.map(({ pin, at }) => <circle key={pin.code} data-code={pin.code} cx={at[0]} cy={at[1]} r={pin.r} className={pin.home ? (pin === told ? "home told" : "home") : pin === told ? "told" : undefined} />)}
            {told && (() => { const at = pins.find((p) => p.pin === told)!.at; return <circle className="ring" cx={at[0]} cy={at[1]} r={told.r + 16} />; })()}
          </g>}
        </svg>
      </div>
      <figcaption>
        <p className="map-says" role="status">{told ? says(told) : !pins.length ? (inside ? `No order from ${areaName(inside)} in this time has a district to draw.` : scene === "europe" ? "No order in this time went to a country in this picture." : "No order in this time has a place to draw.") : inside ? `${areaName(inside)}. Press a ${solid ? "column" : "circle"} for its orders.` : solid ? "Taller columns had more orders. Press one." : "Bigger circles had more orders. Press one."}</p>
        {/* never beside another place's figures: it waits while the mouse is over one */}
        {chosen?.opens && <button className="btn small" style={{ visibility: told === chosen ? undefined : "hidden" }} onClick={() => enter(chosen)}>Show {chosen.home ? "the UK" : chosen.code} close up</button>}
        {home && <p className="note">The UK has a ring of its own. It isn't sized like the others, which would all look tiny beside it.</p>}
        {nearby.length > 1 && <div className="near" role="group" aria-label="Near here"><span className="note">Near here</span>{nearby.map((code) => <button key={code} className="btn small" aria-pressed={code === picked} onClick={() => setPicked(code)}>{uk ? code : find(code)!.name}</button>)}</div>}
        {pins.length > 1 && (solid ? <p className="note">Some columns stand behind others. The list has every place.</p> : !uk && <p className="note">Some circles lie under others. The list has every country.</p>)}
        {undrawn > 0 && british !== undefined ? <p className="note">{plural(undrawn, "UK order")} {undrawn === 1 ? "isn't" : "aren't"} drawn, with no postcode on record that the map knows.</p> : undrawn > 0 && <p className="note">{plural(undrawn, "order")} {uk ? "from" : "to"} {inside ? `other ${inside} places` : scene === "europe" ? "the rest of the world" : "places the map doesn't know"} {undrawn === 1 ? "isn't" : "aren't"} drawn.</p>}
        {!uk ? <p className="map-credit">Outline: Natural Earth.</p> : <p className="map-credit">Contains OS data © Crown copyright and database right 2026. Contains Royal Mail data © Royal Mail copyright and database right 2026. Contains National Statistics data © Crown copyright and database right 2026. Source: Office for National Statistics licensed under the <a href="https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/" target="_blank" rel="noreferrer">Open Government Licence v.3.0</a>.</p>}
      </figcaption>
    </figure>
  );
}
