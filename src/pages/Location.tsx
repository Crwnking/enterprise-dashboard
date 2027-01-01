import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ago, money, plural, showMore } from "../lib/format";
import { londonToday } from "../lib/home";
import { loadProblem } from "../lib/load";
import { abroad, countryMissing, countryName, areaName, askOf, loadPlaces, loadSold, matching, movers, notFound, onMap, WENT, type Area, type Ask, type Both, type LocationPage, type LocationResult, type Mover, type Place, type Sold, type Span } from "../lib/location";
import { rangeWords } from "../lib/sales";
import { useFresh } from "../lib/useFresh";
import { Icon } from "../components/Icon";
import { Marker } from "../components/Marker";
import { PlaceMap } from "../components/PlaceMap";
import { Unroll } from "../components/Unroll";
import { Dates } from "./Sales";

const SPANS: [Span, string][] = [["12m", "12 months"], ["year", "This year"], ["all", "All time"], ["dates", "Dates"]];
const FIRST = 10;

/** Where online orders went. The till doesn't know where its customers live, so shop sales aren't here. */
export function Location() {
  const today = londonToday();
  const [params, setParams] = useSearchParams(), address = params.toString();
  const ask = useMemo(() => askOf(new URLSearchParams(address), today), [address, today]), key = [ask.by, ask.from, ask.last].join();
  const [result, setResult] = useState<{ key: string; r: LocationResult } | null>(null), [error, setError] = useState<{ key: string; text: string } | null>(null), latest = useRef(0);
  const refresh = useCallback(() => {
    const run = ++latest.current;
    loadPlaces(ask).then((r) => { if (run === latest.current) { setResult({ key, r }); setError(null); } },
      (e: unknown) => { if (run === latest.current) setError({ key, text: loadProblem(e, "the places") }); });
    // `key` says everything about `ask` that matters
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  useFresh(refresh);
  // Figures for other dates are never shown as these ones.
  const view = result?.key === key ? result.r : null, problem = error?.key === key ? error.text : null;
  const pick = (by: Span) => setParams(by === "12m" ? {} : by === "dates" ? { by, from: ask.from, to: ask.last } : { by }, { replace: true });
  return (
    <>
      <div className="page-head"><div>
        <h1>Location</h1>
        <p className="sub">
          Online orders, {ask.by === "all" ? "all on record" : <>{rangeWords(ask.from, ask.last)}
            {(!view || view.data.comparable) && <> against {rangeWords(ask.beforeFrom, ask.beforeTo)}{view?.data.until && <>, both up to {view.data.until}</>}</>}</>}
          {view?.source === "live" && <>. Updated {ago(view.fetchedAt)}</>}
        </p>
      </div></div>
      <div className="controls"><div className="pickers">
        <div className="seg" role="group" aria-label="Time">
          {SPANS.map(([by, name]) => <button key={by} aria-pressed={ask.by === by} onClick={() => pick(by)}>{name}</button>)}
          <Marker />
        </div>
        {ask.by === "dates" && <Dates ask={ask} today={today} onPick={(from, to) => setParams({ by: "dates", from, to }, { replace: true })} />}
      </div></div>
      <Unroll byItself open={view?.source === "cached"}><p className="notice" role="status">Showing the copy saved {ago(view?.fetchedAt ?? null)}. It will update when the connection is back.</p></Unroll>
      <Unroll byItself open={!!problem}><div className="error" role="alert">{problem}</div></Unroll>
      {view ? <Places key={key} d={view.data} ask={ask} at={view.fetchedAt} compared={ask.by !== "all"} /> : !problem && <div role="status"><span className="sr-only">Loading…</span><div className="skeleton" style={{ height: 220 }} /></div>}
    </>
  );
}

function Places({ d, ask, at, compared }: { d: LocationPage; ask: Ask; at: string; compared: boolean }) {
  // Until enough orders have a place, "was 0" beside one would be growth that never happened. So no row says it.
  const fair = compared && d.comparable, earlier = compared ? `${rangeWords(d.before_from, d.before_to)}${d.until ? `, up to ${d.until}` : ""}` : "";
  // Without "was", a row for a place with nothing now would say nothing.
  const worth = (x: Both) => fair || x.now.orders > 0 || x.now.sales_pence !== 0, elsewhere = d.elsewhere.filter(worth);
  const areas = fair ? d.areas : d.areas.filter(worth).map((a) => ({ ...a, districts: a.districts.filter(worth) }));
  const known = onMap(d), top = d.areas[0], unknown = d.elsewhere.find((e) => e.went === "unknown"), { more, fewer } = movers(d), sent = d.now.orders - (d.elsewhere.find((e) => e.went === "none")?.now.orders ?? 0) - (unknown?.now.orders ?? 0);
  // the orders whose place was never recorded say nothing about delivery being free either, but their charge is real
  const free = d.now.free - (unknown?.now.free ?? 0);
  const missing = unknown?.now.orders ?? 0, paid = sent - free, each = money(Math.round((d.now.delivery_pence - (unknown?.now.delivery_pence ?? 0)) / Math.max(1, paid)));
  if (!d.now.orders && !d.before.orders && !d.now.sales_pence && !d.before.sales_pence) return <p className="empty">No online orders in this time. New ones come in from the website by themselves.<br /><Link className="btn small" to="/sync">Check that it's working</Link></p>;
  const away = abroad(d);
  return (
    <>
      <p className="lead-line places-lead">
        {!d.now.orders ? `No online orders in this time${d.now.sales_pence < 0 ? `, and ${money(-d.now.sales_pence)} refunded from earlier ones` : ""}.${compared && d.before.orders ? ` There ${d.before.orders === 1 ? "was 1" : `were ${d.before.orders.toLocaleString("en-GB")}`} in the time before, ${earlier}.` : ""}`
          : !known ? (d.now.orders === 1 ? "The one order in this time has no UK postcode on record." : `None of the ${plural(d.now.orders, "order")} in this time has a UK postcode on record.`)
          : <>{d.now.orders === known ? `${plural(known, "order")}, ${known === 1 ? "with its postcode" : "all with a UK postcode"}` : `${known.toLocaleString("en-GB")} of ${plural(d.now.orders, "order")} ${known === 1 ? "has" : "have"} a UK postcode on record`}
            {top!.now.orders > 0 && known > 1 && <>. {d.areas[1]?.now.orders === top!.now.orders ? "As many as any" : "The most"} came from {areaName(top!.area)}: {top!.now.orders.toLocaleString("en-GB")}</>}.</>}
      </p>
      {missing > 0 && <p className="note">{missing === 1 ? "1 order has" : `${missing.toLocaleString("en-GB")} orders have`} no postcode on record.</p>}
      <div className="buying places">
        {(known > 0 || away.orders > 0) && <section className={away.orders > 0 ? "part on-map across" : "part on-map"} aria-labelledby="l-map"><h2 id="l-map">Map</h2><PlaceMap areas={d.areas} countries={d.countries} /></section>}
        <section className="part all-places" aria-labelledby="l-places">
          <h2 id="l-places">Places</h2>
          <Areas areas={areas} ask={ask} at={at} compared={fair} missing={missing > 0} />
          {elsewhere.length > 0 && <ul className="list elsewhere" aria-label="Not in a UK place">{elsewhere.map((e) => <li key={e.went}><span>{WENT[e.went]}</span><Numbers x={e} compared={fair} /></li>)}</ul>}
        </section>
        <div>
          {away.orders > 0 && <Countries d={d} ask={ask} at={at} compared={compared && !!d.countries_comparable} />}
          <section className="part" aria-labelledby="l-moved">
            <h2 id="l-moved">More or fewer orders</h2>
            {!compared ? <p className="empty">All time has nothing before it to compare with.</p>
              : !d.now.orders || !d.before.orders ? <p className="empty">There were no online orders in {d.now.orders ? `the time before, ${earlier}` : "this time"}, so there is nothing to compare.</p>
              : !d.comparable ? <p className="empty">Not shown yet. It needs a place for at least 9 in 10 orders of both times, or filling in old orders would look like growth.</p>
              : !more.length && !fewer.length ? <p className="empty">No place changed by enough to say so. It takes 5 orders and a change of 3.</p>
              : <><Moved title="More" list={more} /><Moved title="Fewer" list={fewer} /></>}
          </section>
          <section className="part" aria-labelledby="l-delivery">
            <h2 id="l-delivery">Delivery</h2>
            {sent > 0 ? <p>{paid <= 0 ? (sent === 1 ? "The one order sent out paid nothing for delivery." : `All ${plural(sent, "order")} sent out paid nothing for delivery.`)
              : !free ? (sent === 1 ? `The one order sent out paid ${each} for delivery.` : `All ${plural(sent, "order")} sent out paid for delivery, ${each} each on average.`)
              : `${free.toLocaleString("en-GB")} of ${plural(sent, "order")} sent out paid nothing for delivery. ${paid === 1 ? `The other one paid ${each}.` : `The rest paid ${each} each on average.`}`}
              {missing > 0 && ` This leaves out the ${missing.toLocaleString("en-GB")} with no postcode on record.`}</p>
              : <p className="empty">No order in this time says how it was sent.</p>}
            <p className="note">This is what customers were charged. What postage cost the shop isn't recorded, so it isn't profit.</p>
          </section>
          <section className="part" aria-labelledby="l-use">
            <h2 id="l-use">Before you advertise</h2>
            <p>The places at the top already buy from you. This counts orders, not people: ten orders may be one good customer.</p>
          </section>
        </div>
      </div>
    </>
  );
}

const Moved = ({ title, list }: { title: string; list: Mover[] }) => list.length > 0 && (
  <><h3>{title}</h3><ul className="list">{list.map((m) => <li key={m.code}><span>{m.name}</span><span className="num">{plural(m.now, "order")}, was {m.before}</span></li>)}</ul></>
);

function Numbers({ x, compared }: { x: Both; compared: boolean }) {
  return <span className="row-end"><span className="num">{plural(x.now.orders, "order")}, {money(x.now.sales_pence)}</span>{compared && <span className="note">was {x.before.orders.toLocaleString("en-GB")}, {money(x.before.sales_pence)}</span>}</span>;
}

/** Every country orders went to, the UK too, so the rows add up to all online orders. */
function Countries({ d, ask, at, compared }: { d: LocationPage; ask: Ask; at: string; compared: boolean }) {
  const [limit, setLimit] = useState(FIRST), away = abroad(d), unsaid = countryMissing(d), rows = d.countries!.filter((c) => compared || c.now.orders > 0 || c.now.sales_pence !== 0), rest = d.no_country;
  return (
    <section className="part" aria-labelledby="l-countries">
      <h2 id="l-countries">Countries</h2>
      <p>{plural(away.orders, "order")} went outside the UK, to {away.countries === 1 ? "1 country" : `${away.countries} countries`}: {money(away.pence)}{away.share !== null && `, ${away.share < 0.01 ? "under 1" : Math.round(away.share * 100)}% of online sales`}.{unsaid > 0 && ` ${unsaid.toLocaleString("en-GB")} more ${unsaid === 1 ? "has" : "have"} no country on record yet, so this may be too few.`}</p>
      <div className="rows">{rows.slice(0, limit).map((c) => <Fold key={c.country} name={countryName(c.country)} x={c} compared={compared}><WhatSold ask={ask} at={at} place={{ country: c.country }} orders={c.now.orders} /></Fold>)}</div>
      {rows.length <= limit && rest && (compared || rest.now.orders > 0 || rest.now.sales_pence !== 0) && <ul className="list elsewhere"><li><span>No country on record</span><Numbers x={rest} compared={compared} /></li></ul>}
      {rows.length > limit && <button className="btn more" onClick={() => setLimit(limit + 20)}>{showMore(20, rows.length - limit)}</button>}
    </section>
  );
}

/** A row that opens. `children` are only made once it is open, so nothing is asked for a place nobody looks at. */
function Fold({ name, x, compared, start = false, always, children }: { name: string; x: Both; compared: boolean; start?: boolean; always?: ReactNode; children: ReactNode }) {
  const [open, setOpen] = useState(start);
  return <details open={start || undefined} onToggle={(e) => setOpen(e.currentTarget.open)}><summary><span className="row-main">{name}</span><Numbers x={x} compared={compared} /></summary>{always}{open && children}</details>;
}

/** What people in one place bought in this time. Asked again each time the page is, `at`, so it never lags behind the figure above it. */
function WhatSold({ ask, at, place, orders }: { ask: Ask; at: string; place: Place; orders: number }) {
  const [sold, setSold] = useState<Sold | string | null>(null), key = [ask.from, ask.last, Object.values(place)[0], at].join(), few = orders < 3;
  useEffect(() => {
    let mine = true; if (few) return;
    loadSold(ask, place).then((s) => { if (mine) setSold(s); }, (e: unknown) => {
      const says = loadProblem(e, "what sold");
      if (mine) setSold((had) => (had && typeof had !== "string" ? had : says));      // a list already there stays
    });
    return () => { mine = false; };
    // `key` says everything about the place and time that matters
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return (
    <div className="what-sold">
      <h3>What sold</h3>
      {few ? <p className="note">Not listed for fewer than 3 orders, as it would show what one person bought.</p>
        : sold && typeof sold !== "string" && sold.few ? <p className="note">Not enough orders with items on record to list.</p>
        : typeof sold === "string" ? <p className="note" role="alert">{sold}</p>
        : !sold ? <p className="note" role="status">Loading…</p>
        : !sold.items.length ? <p className="note">No named product sold here in this time.</p>
        : <><ul className="list">{sold.items.map((i, n) => <li key={n}><span>{i.title}</span><span className="row-end"><span className="num">{money(i.sales_pence)}</span><span className="note">{i.units.toLocaleString("en-GB")} sold</span></span></li>)}</ul>
          <p className="note">{sold.different_items! > sold.items.length ? `The ${sold.items.length} that sold most, of ${sold.different_items!.toLocaleString("en-GB")}. ` : ""}Delivery isn't counted, nor are refunds that didn't say which items came back.</p></>}
    </div>
  );
}

function Areas({ areas, ask, at, compared, missing }: { areas: Area[]; ask: Ask; at: string; compared: boolean; missing: boolean }) {
  const [typed, setTyped] = useState(""), [limit, setLimit] = useState(FIRST), found = matching(areas, typed), want = typed.trim().toUpperCase();
  if (!areas.length) return <p className="empty">No order in this time has a UK place on record.</p>;
  return (
    <>
      <div className="search"><Icon name="search" size={18} />
        <input className="input" type="search" aria-label="Find a place" placeholder="Postcode, like M1" autoComplete="off" value={typed} onChange={(e) => { setTyped(e.target.value); setLimit(FIRST); }} /></div>
      <p className={found.length ? "sr-only" : "empty"} role="status">{!found.length ? notFound(typed, missing) : want ? plural(found.length, "area") : ""}</p>
      {found.length > 0 && (
        <div className="rows">
          {found.slice(0, limit).map((a) => (
            // a search for one place opens it
            <Fold key={`${a.area}${found.length === 1 && want ? "+" : ""}`} name={areaName(a.area)} x={a} compared={compared} start={found.length === 1 && !!want} always={<>
              <ul className="list">{a.districts.map((x) => <li key={x.district ?? "rest"}><span>{x.district ?? (a.districts.length > 1 ? `Other ${a.area} places` : `All ${a.area} places`)}</span><Numbers x={x} compared={compared} /></li>)}</ul>
              {a.districts.some((x) => !x.district) && <p className="note">Postcodes with fewer than 3 orders are grouped together.</p>}</>}>
              <WhatSold ask={ask} at={at} place={{ area: a.area }} orders={a.now.orders} />
            </Fold>
          ))}
        </div>
      )}
      {found.length > limit && <button className="btn more" onClick={() => setLimit(limit + 20)}>{showMore(20, found.length - limit)}</button>}
    </>
  );
}
