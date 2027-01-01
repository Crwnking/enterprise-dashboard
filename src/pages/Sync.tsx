import { useCallback, useEffect, useRef, useState } from "react";
import { isLive } from "../lib/home";
import { source } from "../lib/source";
import { issueKey, type Issue, type IssueKind, type StockSharing, type SyncInfo } from "../lib/sync";
import { loadProblem } from "../lib/load";
import { ago, plural, showMore } from "../lib/format";
import { useFresh } from "../lib/useFresh";
import { RefreshButton } from "../components/RefreshButton";
import { Unroll } from "../components/Unroll";
import { plainError } from "../components/widgets";

const SHOPS = [
  { id: "website", name: "Website", what: "Online orders, products and stock" },
  { id: "till", name: "Till", what: "Shop and cafe sales" },
] as const;

type State = "in" | "stopped" | "off";
function stateOf(info: SyncInfo, shop: (typeof SHOPS)[number]["id"], at: number): State {
  const h = info.sync.find((s) => s.channel === shop);
  return !h?.last_success_at ? "off" : h.consecutive_failures === 0 && isLive(info, shop, at) ? "in" : "stopped";
}
const TAG: Record<State, string> = { in: "Connected", stopped: "Not coming in", off: "Not connected yet" };
const ONE: Record<State, string> = { in: "is coming in", stopped: "has stopped coming in", off: "isn't connected yet" };
const BOTH: Record<State, string> = { in: "are both coming in", stopped: "have both stopped coming in", off: "aren't connected yet" };
/** The page's answer in one line. `at` = when it was read. */
function answer(info: SyncInfo, at: number): string {
  const a = stateOf(info, "website", at), b = stateOf(info, "till", at);
  return a === b ? `The website and the till ${BOTH[a]}.` : `The website ${ONE[a]}. The till ${ONE[b]}.`;
}

const KINDS: { kind: IssueKind; title: string; help: string }[] = [
  { kind: "order_failed", title: "Sales and refunds to check", help: "The figures aren't right for these yet. Each one says why, and is tried again by itself. If one can't be shown any more, stop trying it." },
  { kind: "product_failed", title: "Products that didn't come in", help: "They are tried again by themselves. If one is gone for good, stop trying it." },
  { kind: "bad_barcode", title: "Barcodes that can't be scanned", help: "Mostly damaged by a spreadsheet, or a product code typed in the barcode box. Scan the packet to fix one." },
  { kind: "duplicate_sku", title: "Product codes used twice", help: "Two items share a code, so a search for it finds both. Check the name before counting or selling one." },
  { kind: "negative_stock", title: "Stock below zero on the website", help: "The website sold more than it had. It is counted as 0 here. Each one leaves this list once it is counted, or once the website is back to 0 or more." },
];

function Issues({ issues, onClosed }: { issues: Issue[]; onClosed: () => void }) {
  const [limit, setLimit] = useState(20);
  /** Stopping hides a missing sale, so it takes a second press. */
  const [asking, setAsking] = useState<number | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [names, setNames] = useState<Map<string, string>>(new Map());
  const shown = issues.slice(0, limit);
  useEffect(() => {
    let here = true;
    // Without names the list still says what is wrong, so a failure here isn't worth an error.
    source.issueNames(issues.slice(0, limit)).then((m) => { if (here) setNames(m); }).catch(() => {});
    return () => { here = false; };
  }, [issues, limit]);
  return (
    <>
      <ul className="list">
        {shown.map((i) => (
          <li key={i.id} className="clash">
            <span>{names.get(issueKey(i)) ?? `${i.channel === "till" ? "Till" : "Website"} number ${i.external_id}`}</span>
            <span className="muted small">{i.detail.replace(/^The channel said/, "The website said")}</span>
            {asking === i.id && i.kind === "order_failed" && <span className="small">What was sold on it stays unknown here. Take its items off the shelf and leave them out when you count, even if they are put aside.</span>}
            {(i.kind === "order_failed" || i.kind === "product_failed") && (
              <button className="btn small stop" onClick={() => {
                if (asking !== i.id) return setAsking(i.id);
                setProblem(null);
                source.closeIssue(i.id).then(onClosed).catch(() => setProblem("That wasn't saved. Check the internet connection and try again."));
              }}>{asking === i.id ? "Yes, stop trying it" : "Stop trying"}</button>
            )}
          </li>
        ))}
      </ul>
      <Unroll open={!!problem}><p className="error" role="alert">{problem}</p></Unroll>
      {issues.length > limit && <button className="btn small" onClick={() => setLimit(limit + 20)}>{showMore(20, issues.length - limit)}</button>}
    </>
  );
}

/** Sales at the till, deliveries, losses and counts change the website's stock by the same amount. */
function Sharing({ sharing, onChanged }: { sharing: StockSharing; onChanged: () => void }) {
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const { enabled, count, first } = sharing;
  return (
    <section className="part" aria-labelledby="s-stock">
      <div className="part-head"><h2 id="s-stock">One stock count</h2><span className="tag">{enabled ? "On" : "Off"}</span></div>
      <p className="note">{enabled ? "Sales at the till, deliveries, losses and counts change the stock on the website too, within a few minutes. Book deliveries in here only. Don't type them into the website too."
        : "Nothing is sent to the website. Its stock only changes when something sells online, or when somebody types it in there."}</p>
      {count > 0 && (
        <details>
          <summary><span>{enabled ? "Waiting to be sent" : "Waiting until it is turned on"}</span><span className="num">{count.toLocaleString("en-GB")}</span></summary>
          {count > first.length && <p className="note">The first {first.length} are shown.</p>}
          <ul className="list">{first.map((o, i) => <li key={i} className="clash"><span>{o.item}</span>
            <span className="muted small">{o.checking ? "Being checked against the website's number first" : o.change > 0 ? `Add ${o.change}` : o.change < 0 ? `Take away ${-o.change}` : "No change"}{o.error && `. ${plainError(o.error)}. It tries again by itself.`}</span></li>)}</ul>
        </details>
      )}
      <button className="btn small" disabled={busy} onClick={() => {
        if (!asking) return setAsking(true);
        setBusy(true); setProblem(null);
        source.setStockSharing(!enabled).then(onChanged).catch(() => setProblem("That wasn't saved. Check the internet connection and try again."))
          .finally(() => { setBusy(false); setAsking(false); });
      }}>{asking ? (enabled ? "Yes, stop sending stock" : "Yes, change stock on the website") : enabled ? "Turn off" : "Turn on"}</button>
      <Unroll open={!!problem}><p className="error" role="alert">{problem}</p></Unroll>
    </section>
  );
}

export function Sync() {
  const [read, setRead] = useState<{ info: SyncInfo; at: number } | null>(null);
  const info = read?.info;
  const [error, setError] = useState<string | null>(null);
  const asked = useRef(0);
  const load = useCallback(() => {
    // Only the newest answer counts: a slow one arriving late must not replace it.
    const mine = ++asked.current;
    const newest = () => mine === asked.current;
    return source.sync().then((i) => { if (newest()) { setRead({ info: i, at: Date.now() }); setError(null); } return true; })
      .catch((e: unknown) => { if (newest()) setError(loadProblem(e, "the connections")); return false; });
  }, []);
  useFresh(load);

  return (
    <>
      <div className="page-head">
        <div><h1>Sync</h1><p className="sub">{read ? `${error ? `As it was ${ago(new Date(read.at).toISOString())}: ` : ""}${answer(read.info, read.at)}` : error ? "Nothing to show" : "Loading\u2026"}</p></div>
        <RefreshButton label="Check now" busyLabel={"Checking\u2026"} doneLabel="Checked" onPress={load} />
      </div>
      <Unroll byItself open={!!error}><div className="error" role="alert">{error}</div></Unroll>
      {!info ? !error && <div className="skeleton" style={{ height: 120 }} /> : (
        <>
        {source.sample && <p className="note" style={{ marginBottom: 20 }}>Nothing is connected in the demo. This is how the page looks when sales are coming in.</p>}
        <div className="sheet">
          <div className="shops">
            {SHOPS.map((s) => {
              const h = info.sync.find((x) => x.channel === s.id);
              const state = stateOf(info, s.id, read.at), good = state === "in";
              const partly = good && !!h?.last_error;
              const trouble = good ? null : h?.last_error;
              const seen = info.polled.filter((p) => p.channel === s.id);
              return (
                <section className="part" key={s.id} aria-labelledby={`s-${s.id}`}>
                  <div className="part-head">
                    <h2 id={`s-${s.id}`}>{s.name}</h2>
                    <span className={`tag ${partly ? "warn" : state === "stopped" ? "bad" : ""}`}>{TAG[state]}</span>
                  </div>
                  <p className="note">{s.what}</p>
                  {h?.last_success_at && <p className="note">Last {good ? "checked" : "worked"} {ago(h.last_success_at)}</p>}
                  {partly && (/could(n't| not) be read/.test(h!.last_error!) ? <p className="note">Some orders or products couldn't be read. They are listed below and tried again by themselves.</p>
                    // an amber "Connected" always says why
                    : <p className="note">{plainError(h!.last_error!)}. It tries again by itself.</p>)}
                  {trouble && <p className="error">{plainError(trouble)}. It tries again by itself.</p>}
                  {trouble && plainError(trouble) !== trouble.replace(/\.$/, "") && <details><summary><span>The exact words</span></summary><p className="note">{trouble}</p></details>}
                  {seen.length > 0 && (
                    <ul className="list">
                      {seen.map((p) => <li key={p.resource}><span>{p.resource[0]!.toUpperCase() + p.resource.slice(1)}</span><span className="muted small">{ago(p.last_polled_at)}</span></li>)}
                    </ul>
                  )}
                  {state === "off" && <p className="note">Nothing comes in until it is connected.</p>}
                </section>
              );
            })}
          </div>
          {info.sharing && <Sharing sharing={info.sharing} onChanged={load} />}
          <section className="part" aria-labelledby="s-wait">
            <h2 id="s-wait">Waiting for your yes</h2>
            {info.waiting.length ? (
              <>
                <ul className="list">{info.waiting.map((w) => <li key={w.id}><span className="line-text">{w.summary}</span><span className="muted small">{plural(w.affected_count, "item")}</span></li>)}</ul>
                <p className="note">This list only shows them. Nothing is sent from here.</p>
              </>
            ) : <p className="empty">Nothing. Changes to prices and products appear here first, and none is sent without a yes.</p>}
          </section>
          <section className="part" aria-labelledby="s-issues">
            <h2 id="s-issues">Problems found in the data</h2>
            {!info.issues.length && !info.barcodes.length && <p className="empty">None.</p>}
            {KINDS.map(({ kind, title, help }) => {
              const some = info.issues.filter((i) => i.kind === kind);
              return some.length > 0 && (
                <details key={kind}>
                  <summary><span>{title}</span><span className="num">{some.length.toLocaleString("en-GB")}</span></summary>
                  <p className="note">{help}</p>
                  <Issues issues={some} onClosed={load} />
                </details>
              );
            })}
            {info.barcodes.length > 0 && (
              <details id="barcode-clashes">
                <summary><span>Barcodes on two items</span><span className="num">{info.barcodes.length.toLocaleString("en-GB")}</span></summary>
                <p className="note">Scanning one of these asks which item it is. Check the packets, then correct the wrong one on the website.</p>
                <ul className="list">
                  {info.barcodes.map((b) => (
                    <li key={b.id} className="clash"><span>{b.item}</span><span className="muted small">{b.value} is also on {b.other}</span></li>
                  ))}
                </ul>
              </details>
            )}
          </section>
        </div>
        </>
      )}
    </>
  );
}
