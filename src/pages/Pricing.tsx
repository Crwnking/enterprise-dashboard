import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useCatalogue } from "../lib/catalogue";
import { ago, money, plural } from "../lib/format";
import { LoadError, loadProblem } from "../lib/load";
import { vatInGross } from "../lib/money";
import { earns, loadPricing, looksWrong, lowProfit, needsCost, oneRowEach, priceFor, sameProfit, type Earns, type Panel, type Plan, type Pricing as Facts, type PricingResult, type Row } from "../lib/pricing";
import { nameOf, pence } from "../lib/purchasing";
import { rangeWords } from "../lib/sales";
import { useFresh } from "../lib/useFresh";
import { source } from "../lib/source";
import { useCanSave } from "../lib/useOnline";
import { Thumb } from "../components/Browse";
import { Icon } from "../components/Icon";
import { Marker } from "../components/Marker";
import { Unroll } from "../components/Unroll";
import { FindProduct } from "../components/FindProduct";
import { picksOf } from "../lib/scan";

const LISTS = ["wrong", "low", "cost", "change"] as const;
type List = (typeof LISTS)[number];
const LABEL: Record<List, string> = { wrong: "Looks wrong", low: "Low profit", cost: "Needs a cost", change: "To change" };
const STEP = 50;
/** Below this many sold in a year, a price seen to sell says nothing about the next one. */
const FEW = 10;
const day = (iso: string) => rangeWords(iso, iso);
const percent = (m: number) => (m < 0 ? "Loss" : `${Math.floor(m + 1e-9)}%`);        // down, so 29.9% never reads as having reached 30%
const margin = (e: Earns) => (e.profit === 0 ? "0%" : percent(e.margin));           // a part of a penny either way
const each = (e: Earns) => (e.profit === 0 ? "about break-even" : e.profit < 0 ? `loses ${money(-e.profit)} each` : `${money(e.profit)} profit each, ${percent(e.margin)} margin`);

function usePricing() {
  const [result, setResult] = useState<PricingResult | null>(null), [error, setError] = useState<string | null>(null), turn = useRef(0);
  const refresh = useCallback(() => {
    const mine = ++turn.current;
    return loadPricing().then((r) => { if (mine === turn.current) { setResult(r); setError(null); } })
      .catch((e: unknown) => { if (mine === turn.current) setError(loadProblem(e, "pricing")); });
  }, []);
  useFresh(refresh);
  return { result, error, refresh };
}

interface Item extends Row { key: string; /** in place of the name, for a row about many options */ title?: string; say: string; end: string; under: string }

export function Pricing() {
  const [params, setParams] = useSearchParams(), asked = params.get("show") as List, list: List = LISTS.includes(asked) ? asked : "wrong", open = params.get("open");
  const stock = useCatalogue(), { result, error, refresh } = usePricing(), products = stock.result?.data.products, facts = result?.data;
  const picks = useMemo(() => new Map(picksOf(products)), [products]);
  const lists = useMemo(() => {
    if (!products || !facts) return null;
    const wrong = oneRowEach(looksWrong(products)).map((w): Item => ({ ...w, key: w.option.id, title: w.more ? w.product.title : undefined,
      say: w.more ? `${w.more + 1} options are priced at £0.00. ${w.why.startsWith("Priced at £0.00 and") ? "They're in stock, so anyone can order them for nothing." : "They would be free as soon as stock is added."}` : w.why, end: money(w.option.price ?? 0), under: w.more ? "each" : "" }));
    const low = lowProfit(products, facts).map((l): Item => ({ ...l, key: l.option.id, end: l.earns.profit < 0 ? money(l.earns.profit) : margin(l.earns), under: l.earns.profit < 0 ? "on each" : "margin",
      say: `Sells at ${money(l.option.price!)}, costs ${money(l.cost)} before VAT.${l.option.vatConfirmed ? "" : " VAT rate not confirmed."}${l.year?.units ? ` ${soldWords(l.year)}.` : ""}` }));
    const cost = needsCost(products, facts).map((c): Item => ({ ...c, key: c.option.id, say: c.option.price !== null ? `Sells at ${money(c.option.price)}` : "No price set", end: money(c.year.pence), under: `from ${plural(c.year.units, "item")} in a year` }));
    return { wrong, low, cost };
  }, [products, facts]);
  const waiting = facts?.plans.filter((p) => p.status !== "applied").length ?? 0;
  const known = facts ? Object.keys(facts.costs).length : 0, all = useMemo(() => products?.reduce((n, p) => n + p.options.length, 0) ?? 0, [products]);
  const planned = useMemo(() => new Map(facts?.plans.filter((p) => p.status !== "applied").map((p) => [p.option, p.to])), [facts]);
  const go = (next: { show?: List; open?: string | null }) => {
    const show = next.show ?? list, at = next.open ?? null;
    setParams({ ...(show !== "wrong" && { show }), ...(at && { open: at }) }, { replace: !!open || !at });          // opening one is a step, so Back closes it
  };
  const problem = error ?? stock.error, changed = () => { void refresh(); void stock.refresh(); };
  const found = open?.startsWith("find:") ? picks.get(open.slice(5)) : undefined;
  return (
    <>
      <div className="page-head"><div>
        <h1>Pricing</h1>
        <p className="sub">{facts && products ? <>{known.toLocaleString("en-GB")} of {plural(all, "product or option", "products and options")} {known === 1 ? "has" : "have"} a cost{result.source !== "sample" && <>, updated {ago(result.fetchedAt)}</>}</> : problem ? "Nothing to show" : "Loading…"}</p>
      </div></div>
      <Unroll byItself open={!!problem}><div className="error" role="alert">{problem}{facts && " This is the last copy saved on this device."}</div></Unroll>
      {lists && facts ? (
        <>
          <section className="part first price-find" aria-label="Look up a price">
            <FindProduct label="Look up a price" picks={picks} onPick={(p) => go({ open: `find:${p.option.id}` })} />
            {found && <div className="found-price" key={open} onKeyDown={(e) => { if (e.key === "Escape") { go({}); document.getElementById("b-find")?.focus(); } }}>
              <div className="line-head"><Thumb src={found.product.image} /><FocusTitle>{nameOf(found.product, found.option)}</FocusTitle>
                <button className="icon-btn plain" aria-label="Close" onClick={() => { go({}); document.getElementById("b-find")?.focus(); }}><Icon name="close" size={18} /></button></div>
              <PricePanel row={found} facts={facts} changed={changed} />
            </div>}
          </section>
          <div className="controls"><div className="seg four" role="group" aria-label="Show">
            {LISTS.map((l) => <button key={l} aria-pressed={l === list} onClick={() => go({ show: l })}>{LABEL[l]} <span className="num">{(l === "change" ? waiting : lists[l].length).toLocaleString("en-GB")}</span></button>)}
            <Marker />
          </div></div>
          {list === "wrong" && lists.wrong.length > 0 && <p className="note list-says">{CHECKS}</p>}
          {list === "low" && <><Target facts={facts} changed={changed} /><p className="note list-says">Losses first, then the ones that sold most. Prices here include VAT, costs don't.</p></>}
          {list === "cost" && lists.cost.length > 0 && <div className="actions list-says"><p className="note">These sold in the last 12 months, but nobody has put in what they cost, so their profit isn't known. Start at the top: they bring in the most.</p><Link className="btn" to="/purchasing/new">Book in an invoice</Link></div>}
          {list === "change" ? <ToChange plans={facts.plans} changed={changed} />
            : <Items key={list} items={lists[list]} open={open} onOpen={(k) => go({ open: k })} planned={planned} empty={all ? EMPTY[list](known) : "No products yet. They come in from the website by themselves."} detail={(i) => <PricePanel row={i} many={!!i.title} facts={facts} changed={changed} />} />}
        </>
      ) : !problem && <div role="status"><span className="sr-only">Loading…</span><div className="skeleton" style={{ height: 220 }} /></div>}
    </>
  );
}

const soldWords = (y: Facts["sold"][string]) => (y.units < 0 ? `${(-y.units).toLocaleString("en-GB")} came back in a year, more than sold` : `${y.units.toLocaleString("en-GB")} sold in a year${y.profit === null ? "" : y.profit < 0 ? `, ${money(-y.profit)} lost` : `, ${money(y.profit)} profit`}`);
/** What the first list can and can't see, so an empty one is never read as "every price is right". */
const CHECKS = "This looks for £0.00, a bigger pack that costs less than a smaller one, and one price far above the others of its product. That last one needs at least 3 packs or 4 prices to compare, so with fewer a wrong price isn't noticed.";
const EMPTY: Record<Exclude<List, "change">, (known: number) => ReactNode> = {
  wrong: () => `Nothing found. ${CHECKS}`,
  low: (known) => (known ? "Nothing with a known cost is under the target." : <>No costs yet, so profit can't be worked out. Book in a delivery, or an old invoice, and the products on it show up here.<br /><Link className="btn small" to="/purchasing/new">Book in an invoice</Link></>),
  cost: () => "Everything that sold in the last year has a cost.",
};

function FocusTitle({ children }: { children: ReactNode }) {
  const at = useRef<HTMLHeadingElement>(null);
  useEffect(() => at.current?.focus(), []);
  return <h2 ref={at} tabIndex={-1} className="item-title">{children}</h2>;
}

function Items({ items, open, onOpen, planned, empty, detail }: { planned: Map<string, number>; items: Item[]; open: string | null; onOpen: (key: string | null) => void; empty: ReactNode; detail: (i: Item) => ReactNode }) {
  const [limit, setLimit] = useState(STEP), upTo = Math.max(limit, items.findIndex((i) => i.key === open) + 1);
  if (!items.length) return <p className="empty">{empty}</p>;
  return (
    <>
      <ul className="items prices">
        {items.slice(0, upTo).map((i) => (
          <li key={i.key}>
            <button className="item" aria-expanded={open === i.key} onClick={() => onOpen(open === i.key ? null : i.key)}>
              <Thumb src={i.product.image} />
              <span className="item-main"><span className="item-title">{i.title ?? nameOf(i.product, i.option)}</span><span className="muted small">{i.say}</span>{planned.has(i.key) && <span className="small">{money(planned.get(i.key)!)} is planned, waiting for the website</span>}</span>
              <span className="row-end"><b className="num">{i.end}</b>{i.under && <span className="note">{i.under}</span>}</span>
            </button>
            <Unroll open={open === i.key}><div className="item-more">{detail(i)}</div></Unroll>
          </li>
        ))}
      </ul>
      {items.length > upTo && <button className="btn more" onClick={() => setLimit(upTo + STEP)}>Show {Math.min(STEP, items.length - upTo)} more of {(items.length - upTo).toLocaleString("en-GB")}</button>}
    </>
  );
}

/** What to aim for on every product. */
function Target({ facts, changed }: { facts: Facts; changed: () => void }) {
  const online = useCanSave(), now = facts.target_bp / 100, [text, setText] = useState(String(now)), [busy, setBusy] = useState(false), [said, setSaid] = useState<{ ok: boolean; text: string } | null>(null);
  const n = /^\d{1,2}$/.test(text.trim()) ? Number(text) : 0;
  const save = async () => {
    if (n < 1 || n > 90) return setSaid({ ok: false, text: "The target needs to be a whole number from 1 to 90." });
    setBusy(true); setSaid(null);
    try { await source.setTarget(n * 100); setSaid({ ok: true, text: "Saved. The list below uses it." }); changed(); } catch { setSaid({ ok: false, text: "Couldn't save it. Try again." }); } finally { setBusy(false); }
  };
  return (
    <form className="target" onSubmit={(e) => { e.preventDefault(); void save(); }}>
      <label htmlFor="p-target">Target margin, % of the price without VAT</label>
      <input id="p-target" className="input num" inputMode="numeric" autoComplete="off" value={text} onChange={(e) => { setText(e.target.value); setSaid(null); }} />
      <button className="btn" disabled={busy || !online || n === now}>{busy ? "Saving…" : "Save"}</button>
      {said && <p className={said.ok ? "note" : "error"} role={said.ok ? "status" : "alert"}>{said.text}</p>}
    </form>
  );
}

function PricePanel({ row, many = false, facts, changed }: { row: Row; many?: boolean; facts: Facts; changed: () => void }) {
  const { product, option } = row, cost = facts.costs[option.id], year = facts.sold[option.id], now = earns(option.price, option.vat, cost?.cost), plan = facts.plans.find((p) => p.option === option.id && p.status !== "applied");
  const [more, setMore] = useState<Panel | null>(null), [failed, setFailed] = useState(false), /** something was just saved here, so the keyboard follows it */ [just, setJust] = useState(false), /** what was typed when the website's price turned out to have moved */ [typed, setTyped] = useState<string | null>(null), told = useRef<HTMLParagraphElement>(null);
  const saved = () => { setJust(true); setTyped(null); changed(); };
  useEffect(() => { if (typed !== null) told.current?.focus(); }, [typed]);
  useEffect(() => { let on = true; source.pricePanel(option.id).then((p) => { if (on) setMore(p); }, () => { if (on) setFailed(true); }); return () => { on = false; }; }, [option.id]);
  const link = more?.link ? <a className="btn small" href={more.link} target="_blank" rel="noreferrer">Open on the website</a> : null;
  if (many) return <div className="price-panel"><p>Set these on the website, where you can change all the options of {product.title} together. They leave this list when the new prices come in.</p>{link ?? <p className="note" role="status">{failed ? "Couldn't load the link to the website." : more ? "There is no link to the website here." : "Loading…"}</p>}</div>;
  const vat = option.price && option.vat !== null ? vatInGross(option.price, option.vat) : null;
  return (
    <div className="price-panel">
      <dl className="facts">
        <div><dt>Price now</dt><dd>{option.price === null ? "Not set" : money(option.price)}{vat !== null && <span className="note"> {vat ? `${money(vat)} of it is VAT` : "no VAT in it"}</span>}{option.vat === null ? <span className="note"> VAT rate not known</span> : !option.vatConfirmed && <span className="note"> (VAT rate not confirmed yet)</span>}</dd></div>
        <div><dt>Cost before VAT</dt><dd>{cost ? <>{money(cost.cost)}<span className="note"> {[cost.since && `since ${day(cost.since)}`, cost.supplier].filter(Boolean).join(", ")}</span></> : <>Not known <Link className="btn small" to="/purchasing/new">Book in an invoice</Link></>}</dd></div>
        <div><dt>Profit</dt><dd>{now ? (now.profit < 0 ? <span className="bad-words">Loses {money(-now.profit)} each</span> : each(now)) : <span className="muted">Unknown until its {[!option.price && "price", option.vat === null && "VAT rate", !cost && "cost"].filter(Boolean).join(", ")} {[!option.price, option.vat === null, !cost].filter(Boolean).length > 1 ? "are" : "is"} in</span>}</dd></div>
        <div><dt>Last 12 months</dt><dd>{year?.units ? `${soldWords(year)}` : "None sold"}</dd></div>
        <div><dt>Has sold at</dt><dd>{failed ? "Couldn't load it" : !more ? "Loading…" : more.sold_at.length ? <ul className="sold-at">{more.sold_at.slice(0, 6).map((s) => <li key={s.pence}><span className="num">{money(s.pence)}</span> <span className="note">{plural(s.units, "item")}, {rangeWords(s.first, s.last)}</span></li>)}</ul> : "No sales with this product on them"}</dd></div>
      </dl>
      {plan ? <PlanRow plan={plan} changed={saved} inPanel focus={just} /> : <>{typed !== null && <p ref={told} tabIndex={-1} className="error" role="alert">The price on the website changed after this page was loaded, so nothing was saved. Look at the price now, then review your change again.</p>}
        <TryPrice key={option.price} start={typed ?? ""} moved={setTyped} focus={just} row={row} cost={cost?.cost ?? null} now={now} few={(year?.units ?? 0) < FEW} target={facts.target_bp} changed={saved} refresh={changed} /></>}
      {link}
    </div>
  );
}

function TryPrice({ row, cost, now, few, target, focus, start, moved, changed, refresh }: { start: string; moved: (typed: string) => void; refresh: () => void; focus: boolean; row: Row; cost: number | null; now: Earns | null; few: boolean; target: number; changed: () => void }) {
  const { product, option } = row, online = useCanSave();
  const [text, setText] = useState(start), [reviewing, setReviewing] = useState(false), [back, setBack] = useState(false), [reason, setReason] = useState(""), [busy, setBusy] = useState(false), [error, setError] = useState<string | null>(null);
  const review = useRef<HTMLHeadingElement>(null), to = pence(text), next = to ? earns(to, option.vat, cost) : null, same = sameProfit(now, next), goal = cost !== null && option.vat !== null ? priceFor(cost, option.vat, target) : null;
  useEffect(() => { if (reviewing) review.current?.focus(); }, [reviewing]);
  const usable = !!to && to !== option.price && option.price !== null, id = `try-${option.id}`;
  const save = async () => {
    setBusy(true); setError(null);
    try { await source.planPrice(row, to!, reason.trim()); changed(); }
    catch (e) {
      if (e instanceof LoadError && e.code === "changed") { setReviewing(false); moved(text); return refresh(); }
      setError(e instanceof LoadError && e.code === "other_price" ? "Another price is already approved and waiting for the website. Only someone who can approve prices can replace it." : e instanceof LoadError && e.reached ? "The server wouldn't save it. Try again in a minute." : "Couldn't reach the server. Try again when you're online: a second try replaces the first."); if (e instanceof LoadError && e.code === "other_price") refresh();
    }
    finally { setBusy(false); }
  };
  if (reviewing && to) return (
    <section className="review" aria-labelledby={`${id}-h`}>
      <h3 id={`${id}-h`} ref={review} tabIndex={-1}>Review change</h3>
      <table className="before-after"><thead><tr><th scope="col"><span className="sr-only">What</span></th><th scope="col">Now</th><th scope="col">New</th></tr></thead><tbody>
        <tr><th scope="row">Price</th><td className="num">{money(option.price!)}</td><td className="num"><b>{money(to)}</b></td></tr>
        <tr><th scope="row">Profit each</th><td className="num">{now ? money(now.profit) : "Unknown"}</td><td className="num">{next ? money(next.profit) : "Unknown"}</td></tr>
        <tr><th scope="row">Margin</th><td className="num">{now ? margin(now) : "Unknown"}</td><td className="num">{next ? margin(next) : "Unknown"}</td></tr>
      </tbody></table>
      <p className="note">This app can't change the website. Approving puts it on the "To change" list, and someone types it in there. The website keeps selling at {money(option.price!)} until then.</p>
      {next && next.profit < 0 && <p className="note ask"><Icon name="alert" size={16} /> This sells for less than it costs.</p>}
      <div className="field"><label htmlFor={`${id}-why`}>Why, if you want to note it</label><input id={`${id}-why`} className="input" maxLength={300} autoComplete="off" value={reason} onChange={(e) => setReason(e.target.value)} /></div>
      <div className="actions"><button className="btn primary" disabled={busy || !online} onClick={() => void save()}>{busy ? "Saving…" : `Approve ${money(to)}`}</button><button className="btn" disabled={busy} onClick={() => { setReviewing(false); setBack(true); }}>Go back</button></div>
      {!online && <p className="note">You're offline. Approve it when you're back online.</p>}
      {error && <p className="error" role="alert">{error}</p>}
    </section>
  );
  return (
    <section className="try-price" aria-label={`Try a price for ${nameOf(product, option)}`}>
      <div className="field"><label htmlFor={id}>Try a price</label>
        <div className="actions"><input id={id} className="input num" inputMode="decimal" autoComplete="off" placeholder="£" autoFocus={focus} aria-invalid={(!!text.trim() && !to) || undefined} value={text} onChange={(e) => setText(e.target.value)} />
          {goal !== null && goal !== option.price && <button className="btn small" onClick={() => setText((goal / 100).toFixed(2))}>{money(goal)} reaches {target / 100}%</button>}</div></div>
      <div role="status">
        {text.trim() && !to ? <p className="note">Type an amount, like 7.99.</p> : next ? <>
          <p>At {money(to!)}: <b>{each(next)}</b>.</p>
          {same && same.way !== "same" && <p>{same.way === "fewer" ? (same.percent ? `You'd make the same if you sold up to ${same.percent}% fewer.` : "You'd make about the same only if you sold just as many.") : `You'd need to sell ${same.percent}% more to make the same.`} <span className="note">That's a sum, not a forecast{few ? ": too few have sold to know how buyers react" : ""}.</span></p>}
        </> : to ? <p className="note">Profit can't be worked out until {option.vat === null ? "its VAT rate" : "its cost"} is in. You can still plan the price.</p> : null}
      </div>
      {option.price !== null && <button className="btn" autoFocus={back} disabled={!usable} onClick={() => setReviewing(true)}>Review change</button>}
      {option.price === null && <p className="note">It has no price on the website yet. Set the first one there.</p>}
    </section>
  );
}

function ToChange({ plans, changed }: { plans: Plan[]; changed: () => void }) {
  const waiting = plans.filter((p) => p.status !== "applied"), done = plans.filter((p) => p.status === "applied");
  const [off, setOff] = useState<string | null>(null), said = useRef<HTMLParagraphElement>(null);
  useEffect(() => { if (off) said.current?.focus(); }, [off]);
  const words = off && <p ref={said} tabIndex={-1} className="success moved" role="status">{off} was taken off the list. Its price stays as it is.</p>;
  if (!plans.length) return <>{words}<p className="empty">Nothing to change. A price you approve waits here until it's been typed into the website.</p></>;
  return (
    <>
      {words}
      {waiting.length > 0 ? <><p className="note">{source.sample ? "Type each new price into the website. With real data it ticks itself off when the next update brings it in." : "Type each new price into the website. It ticks itself off when the next update brings it in."}</p><ul className="order-list plans">{waiting.map((p) => <li key={p.id}><PlanRow plan={p} changed={(dropped) => { setOff(dropped ? p.title : null); changed(); }} /></li>)}</ul></> : <p className="empty">Everything approved is on the website.</p>}
      {done.length > 0 && <section className="part" aria-labelledby="p-done"><h2 id="p-done">Done in the last 2 weeks</h2><ul className="order-list">{done.map((p) => <li key={p.id}><span className="row-main"><span>{p.title}</span><span className="note">{ago(p.at)}{p.by && `, asked for by ${p.by}`}</span></span><span className="row-end num">{money(p.to)}<span className="note">was {money(p.from)}</span></span></li>)}</ul></section>}
    </>
  );
}

function PlanRow({ plan: p, changed, inPanel = false, focus = false }: { plan: Plan; changed: (dropped?: boolean) => void; inPanel?: boolean; focus?: boolean }) {
  const top = useRef<HTMLParagraphElement>(null);
  useEffect(() => { if (focus) top.current?.focus(); }, [focus]);
  const online = useCanSave(), [busy, setBusy] = useState(false), [error, setError] = useState(false), pending = p.status === "pending";
  const run = async (what: () => Promise<unknown>, dropped = false) => { setBusy(true); setError(false); try { await what(); changed(dropped); } catch { setError(true); } finally { setBusy(false); } };
  return (
    <div className="plan">
      <p ref={top} tabIndex={-1}>{!inPanel && <><span className="item-title">{p.title}</span><br /></>}<s className="num muted">{money(p.from)}</s> <b className="num">{money(p.to)}</b> <span className="note">{pending ? "waiting for a yes" : "to type into the website"}</span></p>
      {p.reason && <p className="note">{p.reason}</p>}
      {p.now !== null && p.now !== p.from && p.now !== p.to && <p className="note ask"><Icon name="alert" size={16} /> The website's price is now {money(p.now)}, not {money(p.from)}. Check it before changing it.</p>}
      <div className="actions">
        {pending && <button className="btn primary" disabled={busy || !online} onClick={() => void run(() => source.approvePrice(p.id))}>Approve {money(p.to)}</button>}
        {!pending && !inPanel && p.link && <a className="btn small" href={p.link} target="_blank" rel="noreferrer" aria-label={`Open ${p.title} on the website`}>Open on the website</a>}
        <button className="btn small ghost" disabled={busy || !online} aria-label={`Take ${p.title} off the list`} onClick={() => void run(() => source.dropPrice(p.id), true)}>Take it off the list</button>
      </div>
      {error && <p className="error" role="alert">Couldn't save that. Look at the list again before trying once more.</p>}
    </div>
  );
}
