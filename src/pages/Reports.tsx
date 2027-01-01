import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { printPage, saveFile } from "../lib/paper";
import { useCatalogue } from "../lib/catalogue";
import { money, shortDate } from "../lib/format";
import { londonToday } from "../lib/home";
import { loadProblem } from "../lib/load";
import { fileName, finished, headline, loadReport, seenWeek, sections, sheets, spanName, spanOf, type Report, type Section, type Span } from "../lib/report";
import { askOf, rangeWords, readSales } from "../lib/sales";
import { SHOP_NAME } from "../lib/shop";
import { workbook, type Cell } from "../lib/xlsx";
import { Icon } from "../components/Icon";

/** The report last opened, so coming back lands on it. */
let last: string | null = null;
/** The list as it was left, for the page's own way back. */
let leftAt = "/reports";
const to = (s: Span) => `/reports?${s.by}=${s.from}`;

export function Reports() {
  const [params] = useSearchParams(), span = spanOf(params), asked = params.has("week") || params.has("month");
  return span ? <OneReport key={span.by + span.from} span={span} /> : <List wrong={asked} />;
}

const NOTHING = <p className="empty">Reports fill in by themselves once sales come in from the website or the till. <Link to="/sync">See what is connected</Link></p>;

function List({ wrong }: { wrong: boolean }) {
  // how many are shown is in the address, so Back finds the list as it was left
  const [params, setParams] = useSearchParams(), many = (key: string, least: number) => Math.min(500, Math.max(least, Number(params.get(key)) || 0)), weeks = many("weeks", 8), months = many("months", 12);
  const more = (key: string, n: number) => setParams((p) => { p.set(key, String(n)); return p; }, { replace: true });
  useEffect(() => { if (last) document.querySelector<HTMLElement>(`.reports a[href="${last}"]`)?.focus(); last = null; }, []);
  const list = (title: string, id: string, spans: Span[], more: (() => void) | null) => (
    <section className="part" aria-labelledby={id}>
      <h2 id={id}>{title}</h2>
      <div className="rows reports">{spans.map((s) => <Link key={s.from} to={to(s)} onClick={() => { last = to(s); const p = new URLSearchParams(params); p.delete("week"); p.delete("month"); leftAt = p.size ? `/reports?${p}` : "/reports"; }}><span className="row-main">{rangeWords(s.from, s.to)}</span><Icon name="right" size={16} /></Link>)}</div>
      {more && <button className="btn" onClick={more}>Show older</button>}
    </section>
  );
  const w = finished("week", weeks), m = finished("month", months);
  // The list is only dates, so ask whether there is anything to report. Without an answer the list stays.
  const [nothing, setNothing] = useState(false), newest = finished("week", 1)[0]?.from;
  useEffect(() => {
    let on = true;
    if (newest) readSales(askOf(new URLSearchParams({ by: "week", on: newest }))).then((d) => { if (on) setNothing(!Object.values(d.on_record).some(Boolean)); }, () => {});
    return () => { on = false; };
  }, [newest]);
  return (
    <>
      <div className="page-head"><div><h1>Reports</h1><p className="sub">Finished weeks and months, to read, print or save as a spreadsheet</p></div></div>
      {wrong && <p className="note ask" role="status"><Icon name="alert" size={16} /> That week or month isn't finished, or isn't on record. Pick one here.</p>}
      {nothing ? NOTHING : <div className="buying">{list("Weeks", "r-weeks", w, w.length === weeks ? () => more("weeks", weeks + 26) : null)}{list("Months", "r-months", m, m.length === months ? () => more("months", months + 24) : null)}</div>}
    </>
  );
}

function OneReport({ span }: { span: Span }) {
  const stock = useCatalogue();
  // a list read on an earlier day isn't "today"
  const products = stock.result && stock.result.source !== "cached" && londonToday(new Date(stock.result.fetchedAt)) === londonToday() ? stock.result.data.products : stock.error ? null : undefined;
  const [report, setReport] = useState<Report | null>(null), [error, setError] = useState<string | null>(null), [again, setAgain] = useState(0), [printing, setPrinting] = useState(false), [saved, setSaved] = useState(false);
  const top = useRef<HTMLHeadingElement>(null), newest = finished(span.by, 1)[0]?.from === span.from;
  useEffect(() => {
    let on = true; setError(null);
    loadReport(span).then((r) => { if (on) { setReport(r); seenWeek(span); } },
      (e: unknown) => { if (on) setError(loadProblem(e, "this report")); });
    return () => { on = false; };
    // the span is this page's key, so it never changes here
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [again]);
  useEffect(() => { document.documentElement.scrollTop = 0; top.current?.focus({ preventScroll: true }); }, []);
  useEffect(() => {
    if (!printing) return;
    const done = () => setPrinting(false), title = document.title;
    document.title = fileName(span).replace(".xlsx", "");          // the name a saved PDF is given
    window.addEventListener("afterprint", done, { once: true });
    printPage();
    return () => { document.title = title; window.removeEventListener("afterprint", done); };
  }, [printing, span]);
  const all = useMemo(() => (report ? sections(report, products, newest) : null), [report, products, newest]);
  useEffect(() => { document.title = `${spanName(span)}, report`; return () => { document.title = "Enterprise Dashboard"; }; }, [span]);
  useEffect(() => { if (!saved) return; const t = window.setTimeout(() => setSaved(false), 4000); return () => window.clearTimeout(t); }, [saved]);
  const save = () => {
    if (saved) return;                                        // a double press makes one file
    setError(null);
    setSaved(true);
    saveFile(fileName(span), "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", workbook(sheets(report!, all!)))
      .catch(() => { setSaved(false); setError("The spreadsheet couldn't be saved on this device. Try again, or use another browser."); });
  };
  return (
    <>
      <Link className="btn small back" to={leftAt}><Icon name="left" size={16} /> Reports</Link>
      <article className="report" data-printing={printing || undefined}>
        <p className="on-paper-only">{SHOP_NAME}. Made on {rangeWords(londonToday(), londonToday())}</p>
        <div className="page-head"><div><h1 ref={top} tabIndex={-1}>{spanName(span)}</h1>{report && <p className="lead-line">{headline(report)}</p>}</div>
          {!!all?.length && <div className="actions"><button className="btn" onClick={() => setPrinting(true)}>Print or save as PDF</button><button className="btn" onClick={save}>Spreadsheet</button><span className="note" role="status">{saved && `${fileName(span)} was sent to your downloads.`}</span></div>}</div>
        {error && <><div className="error" role="alert">{error}</div><button className="btn" onClick={() => setAgain(again + 1)}>Try again</button></>}
        {all && !all.length && NOTHING}
        {all ? all.map((s) => <Table key={s.title} s={s} />) : !error && <div role="status"><span className="sr-only">Loading…</span><div className="skeleton" style={{ height: 320 }} /></div>}
      </article>
    </>
  );
}

const show = (c: Cell) => (c === null ? "" : typeof c === "number" ? c.toLocaleString("en-GB") : typeof c === "string" ? c : "pence" in c ? money(c.pence) : "day" in c ? shortDate(c.day) : c.bold);
function Table({ s }: { s: Section }) {
  const id = `r-${s.title.replace(/\W+/g, "-").toLowerCase()}`, box = useRef<HTMLDivElement>(null), [wide, setWide] = useState(false);
  useEffect(() => {
    const el = box.current; if (!el || typeof ResizeObserver === "undefined") return;
    const seen = new ResizeObserver(() => setWide(el.scrollWidth > el.clientWidth + 1));
    seen.observe(el); seen.observe(el.firstElementChild!);
    return () => seen.disconnect();
  }, []);
  return (
    <section className="part" aria-labelledby={id}>
      <h2 id={id}>{s.title}</h2>
      {wide && <p className="note swipe">Swipe the table sideways to see all of it.</p>}
      {s.rows.length > 0 && <div ref={box} className="table-wrap" tabIndex={0} role="group" aria-labelledby={id}><table className="figures">
        <thead><tr>{s.columns.map((c, i) => <th key={i} scope="col">{c || <span className="sr-only">What</span>}</th>)}</tr></thead>
        <tbody>{s.rows.map((r, y) => <tr key={y} data-total={(s.total && y === s.rows.length - 1) || undefined}>{r.map((c, x) => (x ? <td key={x} data-word={typeof c === "string" || undefined}>{show(c)}</td> : <th key={x} scope="row">{show(c)}</th>))}</tr>)}</tbody>
      </table></div>}
      {!s.rows.length && !s.note && <p className="empty">Nothing in this time.</p>}
      {s.note && <p className="note">{s.note}</p>}
    </section>
  );
}
