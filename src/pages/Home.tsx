import { useCallback, useEffect, useRef, useState } from "react";
import { usePrefs } from "../lib/usePrefs";
import { addDays, loadHome, londonToday, missingSales, notImported, type ChartDay, type HomeResult, type ReportChannel } from "../lib/home";
import { Link } from "react-router-dom";
import { ago, shortDate } from "../lib/format";
import { dropAsk, finished, readyWeek, weekDrop, type Drop } from "../lib/report";
import { FIRST_DAY, readSales } from "../lib/sales";
import { bestSellerOut, useCatalogue } from "../lib/catalogue";
import { LoadError } from "../lib/load";
import { useFresh } from "../lib/useFresh";
import { DEFAULT_PREFS, WIDGETS, type WidgetId } from "../lib/prefs";
import { CHANNEL_LABEL, WIDGET_DEFS, weekLoading } from "../components/widgets";
import { Icon } from "../components/Icon";
import { Marker } from "../components/Marker";
import { Unroll } from "../components/Unroll";

const CHANNELS: ReportChannel[] = ["all", "shop", "online", "cafe"];

function greeting(now = new Date()): string {
  const hour = Number(new Intl.DateTimeFormat("en-GB", { hour: "numeric", hour12: false, timeZone: "Europe/London" }).format(now));
  return hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
}

const yesterday = () => addDays(londonToday(), -1);

const sundayOf = (day: string) => addDays(day, (7 - new Date(`${day}T12:00:00Z`).getUTCDay()) % 7);

/** The last day of that day's week (Monday to Sunday), or today when the week isn't over. */
const weekEnd = (day: string, today: string) => (sundayOf(day) < today ? sundayOf(day) : today);

/** Today's figures are kept up to date and a day that was over is whole. Ones read part-way through a day that has ended since are neither. */
const inDate = ({ data, fetchedAt }: HomeResult, today: string) => data.day === today || data.day < londonToday(new Date(fetchedAt));

/** That day's week with no figures in it yet. */
const emptyWeek = (day: string): ChartDay[] => Array.from({ length: 7 }, (_, i) => ({ day: addDays(sundayOf(day), i - 6), sales: null, previous: null }));

/**
 * Home: opens on today against the same day last week. One main panel leads: the day's takings beside the week,
 * where each bar is a button for its day. Jobs sit beside it and the slower figures under it. Each person can reorder
 * the parts inside those three areas, or hide them.
 */
export function Home() {
  const { prefs, update, motion } = usePrefs();
  /** null = today, so a screen left open overnight moves on to the new day. */
  const [picked, setPicked] = useState<string | null>(null);
  const today = londonToday();
  const day = picked ?? today;
  const page = useRef<HTMLDivElement>(null);
  /** How tall each part was, held while another day loads, so the chart stays under the finger that pressed it. */
  const [held, setHeld] = useState<Record<string, number>>({});
  /** What is in the date box while it is being typed. The page moves only once it is a real day, up to today. */
  const [typed, setTyped] = useState<string | null>(null);
  const setDay = (d: string) => {
    setTyped(null);
    if (view) setHeld(Object.fromEntries([...page.current!.querySelectorAll<HTMLElement>("[data-part]")].map((p) => [p.dataset.part!, p.offsetHeight])));
    setPicked(d === londonToday() ? null : d);
  };
  const [channel, setChannel] = useState<ReportChannel>("all");
  const [result, setResult] = useState<HomeResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  /** Every day that was loaded, for the chart: the server leaves out the days after the one asked for. */
  const [loaded, setLoaded] = useState<Record<string, HomeResult>>({});

  const latest = useRef(0);

  const refresh = useCallback(() => {
    const run = ++latest.current;
    loadHome(picked ?? undefined)
      .then((r) => {
        if (run !== latest.current) return;
        setResult(r); setError(null);
        setLoaded((l) => ({ ...l, [r.data.day]: r }));
      })
      .catch((e: unknown) => {
        if (run !== latest.current) return;
        setError(e instanceof LoadError && e.reached
          ? "Couldn't load the numbers. The server had a problem. This page tries again every minute."
          : "Couldn't load the numbers. Check the internet connection and try again.");
      });
  }, [picked]);

  useFresh(refresh);

  const products = useCatalogue().result?.data.products;
  const bestOut = products ? products.flatMap((p) => p.options).filter(bestSellerOut).length : null;
  /** The last finished week, once it could be checked. */
  const [checked, setChecked] = useState<{ from: string; drop: Drop | null } | null>(null);
  const weekFrom = finished("week", 1, today)[0]?.from, drop = weekFrom && checked?.from === weekFrom ? checked.drop : undefined;
  /** Asked again with each new set of figures until there is an answer: on a Monday the last sales may still be coming in. */
  const again = drop === undefined ? result : null, asking = useRef(false);
  useEffect(() => {
    const week = finished("week", 1, londonToday())[0];
    // A shop that has only just started has no four weeks to compare with yet.
    if (!again || !week || !weekFrom || week.from !== weekFrom || dropAsk(week).by !== "dates" || asking.current) return;
    asking.current = true;
    readSales(dropAsk(week)).then((d) => { const found = weekDrop(d, week, Date.now()); if (found !== undefined) setChecked({ from: weekFrom, drop: found }); }).catch(() => {}).finally(() => { asking.current = false; });
  }, [weekFrom, again]);

  const end = weekEnd(day, today);
  useEffect(() => {
    if (day === end) return;
    let here = true;
    const load = () => void loadHome(end === today ? undefined : end)
      .then((r) => { if (here && r.data.day === end) setLoaded((l) => ({ ...l, [end]: r })); })
      .catch(() => {}); // The chart still shows the days up to the one picked.
    load(); // Even a week that was loaded before: a sale can arrive late.
    // Today's bar keeps up while an older day is open, and one lost answer can't leave gaps in a past week.
    const timer = window.setInterval(load, 60_000);
    return () => { here = false; window.clearInterval(timer); };
  }, [day, end, today]);

  // Numbers for another day are never shown as this one. The offline copy may be older than
  // today; it is shown under its own date.
  const view = result && ((result.data.day === day && inDate(result, today)) || (!picked && result.source === "cached")) ? result : null;
  const shownDay = view?.data.day ?? day;
  /** About the connections, not the day, so it stays while another day loads. */
  const missing = result && missingSales(result.data, new Date(result.fetchedAt).getTime());

  const shown = prefs.home;
  const lastWeek = readyWeek();
  const hidden = WIDGETS.filter((w) => !shown.includes(w));

  const weekOf = (r?: HomeResult) => (r && inDate(r, today) ? r.data.week_days : undefined);
  const full = weekOf(loaded[weekEnd(shownDay, today)]);
  const known = view?.data.week_days ?? full ?? Object.values(loaded).map(weekOf).find((w) => w?.some((d) => d.day === day));
  /** While another day loads the chart stays: with its week's bars if they are known, else empty until they come. */
  const days = known?.map((d, i) => (d.sales ? d : { ...d, sales: full?.[i]?.sales ?? null }))
    ?? (result && !error && !notImported(result.data, channel) ? emptyWeek(day) : undefined);
  const inArea = (area: string) => shown.filter((w) => WIDGET_DEFS[w].area === area);

  /** Swaps with its neighbour in the same area. */
  function move(id: WidgetId, by: -1 | 1) {
    const mates = inArea(WIDGET_DEFS[id].area);
    const other = mates[mates.indexOf(id) + by];
    if (!other) return;
    update({ home: shown.map((w) => (w === id ? other : w === other ? id : w)) });
  }

  function titleOf(id: WidgetId): string {
    if (shownDay === today) return WIDGET_DEFS[id].title;
    if (id === "today") return `Sales on ${shortDate(shownDay)}`;
    if (id === "week") return `Week to ${shortDate(shownDay)}`;
    return id === "top" ? `Top items, week to ${shortDate(shownDay)}` : WIDGET_DEFS[id].title;
  }

  const part = (id: WidgetId, i: number, mates: WidgetId[]) => {
    const def = WIDGET_DEFS[id];
    return (
      <section key={id} className={`part p-${id}${editing ? " editing" : ""}`} aria-labelledby={`w-${id}`} data-part={id} style={{ minHeight: view ? undefined : held[id] }}>
        <div className="part-head">
          <h2 id={`w-${id}`}>
            {titleOf(id)}
            {def.byChannel && channel !== "all" && <span className="muted">, {CHANNEL_LABEL[channel].toLowerCase()}</span>}
          </h2>
          {editing && (
            <div className="edit-bar">
              <button className="icon-btn" onClick={() => move(id, -1)} disabled={i === 0} aria-label={`Move ${def.title} earlier`}><Icon name="up" size={16} /></button>
              <button className="icon-btn" onClick={() => move(id, 1)} disabled={i === mates.length - 1} aria-label={`Move ${def.title} later`}><Icon name="down" size={16} /></button>
              <button className="icon-btn" onClick={() => update({ home: shown.filter((w) => w !== id) })} aria-label={`Hide ${def.title}`}><Icon name="hide" size={16} /></button>
            </div>
          )}
        </div>
        {view ? def.render({ data: view.data, at: new Date(view.fetchedAt).getTime(), channel, motion, days, onDay: setDay, alerts: { bestOut, drop } })
              : id === "week" && days ? weekLoading({ days, channel, picked: day, onDay: setDay }, held.sum)
              : <><div className="skeleton" style={{ height: 40, width: "60%" }} /><div className="skeleton" /></>}
      </section>
    );
  };
  const lead = inArea("lead"), side = inArea("side"), others = inArea("rest");

  return (
    <div ref={page}>
      <div className="page-head" data-part="head" style={{ minHeight: view ? undefined : held.head }}>
        <div>
          <h1>{greeting()}</h1>
          <p className="sub">
            {view ? `${shownDay === today ? "Today" : shortDate(shownDay)} against ${shortDate(view.data.compare_day)}` : error ? "No numbers to show" : "Loading\u2026"}
            {view?.source === "live" && <>, updated {ago(view.fetchedAt)}</>}
          </p>
        </div>
        <button className="btn small" onClick={() => setEditing((e) => !e)} aria-pressed={editing}>
          {editing ? "Done" : "Edit home"}
        </button>
      </div>
      {result && lastWeek && !notImported(result.data, "all") && <p className="ready"><Link className="btn small" to={`/reports?week=${lastWeek.from}`}>Last week's report is ready<Icon name="right" size={16} /></Link></p>}

      <div className="controls">
        <div className="pickers">
          <div className="seg" role="group" aria-label="Day">
            <button aria-pressed={day === today} onClick={() => setDay(londonToday())}>Today</button>
            <button aria-pressed={day === yesterday()} onClick={() => setDay(yesterday())}>Yesterday</button>
            <Marker />
          </div>
          <label className="sr-only" htmlFor="pick-day">Pick a day</label>
          <input id="pick-day" className="input date" type="date" value={typed ?? day} min={FIRST_DAY} max={today} onBlur={() => setTyped(null)}
                 onChange={(e) => { const d = e.target.value; if (d >= FIRST_DAY && d <= today) setDay(d); else setTyped(d); }} />
        </div>
        <div className="seg" role="group" aria-label="Channel">
          {CHANNELS.map((c) => (
            <button key={c} aria-pressed={channel === c} onClick={() => setChannel(c)}>
              {c === "all" ? <>All<span className="roomy-only"> channels</span></> : CHANNEL_LABEL[c]}
            </button>
          ))}
          <Marker />
        </div>
      </div>

      {result && (
        <>
          <Unroll byItself open={view?.source === "cached"}>
            <p className="notice" role="status">Showing the copy saved {ago(result.fetchedAt)}. It will update when the connection is back.</p>
          </Unroll>
          <Unroll byItself open={!!missing}><p className="notice" role="status">{missing}</p></Unroll>
        </>
      )}
      <Unroll byItself open={!!error}><div className="error" role="alert">{error}</div></Unroll>

      {editing && (
        <div className="notice edit">
          <div className="part-head">
            <h2>Edit home</h2>
            <button className="btn small" onClick={() => update({ home: DEFAULT_PREFS.home })}>Reset layout</button>
          </div>
          <p className="note">Use the arrows on each part to move it, or the eye to hide it. Hidden parts are below.</p>
          {hidden.length ? (
            <div className="hidden-parts">
              {hidden.map((w) => (
                <button key={w} className="btn small" onClick={() => update({ home: [...shown, w] })}>
                  <Icon name="plus" size={14} /> {WIDGET_DEFS[w].title}
                </button>
              ))}
            </div>
          ) : <p className="note">Every part is showing.</p>}
        </div>
      )}

      <div className={`home${side.length && (lead.length || others.length) ? " railed" : ""}`}>
        {lead.length > 0 && <div className="lead"><div className={`lead-in n${lead.length}`}>{lead.map(part)}</div></div>}
        {side.length > 0 && <div className="side">{side.map(part)}</div>}
        {others.length > 0 && <div className="rest">{others.map(part)}</div>}
      </div>
      {!shown.length && <p className="empty">Every part is hidden. Press “Edit home” to add some back.</p>}
    </div>
  );
}
