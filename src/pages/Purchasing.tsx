import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { printPage } from "../lib/paper";
import { savedDraft } from "../lib/draft";
import { useCatalogue, type Product } from "../lib/catalogue";
import { ago, money, plural } from "../lib/format";
import { londonToday } from "../lib/home";
import { LoadError, loadProblem } from "../lib/load";
import { loadPurchasing, nameOf, orderText, toOrder, type Delivery, type OrderGroup, type Purchasing as Buying, type PurchasingResult, type StockSaid } from "../lib/purchasing";
import { rangeWords } from "../lib/sales";
import { useFresh } from "../lib/useFresh";
import { SHOP_NAME } from "../lib/shop";
import { source } from "../lib/source";
import { useCanSave } from "../lib/useOnline";
import { Marker } from "../components/Marker";
import { Unroll } from "../components/Unroll";

/** The last copy, a newer one when it arrives, and what to say when it doesn't. */
export function usePurchasing(first = 50) {
  const [result, setResult] = useState<PurchasingResult | null>(null), [error, setError] = useState<string | null>(null);
  const turn = useRef(0), limit = useRef(first);
  const refresh = useCallback((more = false) => {
    const mine = ++turn.current;
    if (more) limit.current = Math.min(5000, limit.current + 200);
    return loadPurchasing(limit.current).then((r) => { if (mine === turn.current) { setResult(r); setError(null); } })
      .catch((e: unknown) => { if (mine === turn.current) setError(loadProblem(e, "purchasing")); });
  }, []);
  const again = useCallback(() => refresh(), [refresh]);
  useFresh(again);
  return { result, error, refresh };
}

export function Purchasing() {
  const [params, setParams] = useSearchParams(), past = params.get("show") === "deliveries";
  const { result, error, refresh } = usePurchasing(), stock = useCatalogue();
  const products = stock.result?.data.products;
  const groups = useMemo(() => (result && products ? toOrder(products, result.data) : null), [result, products]);
  const n = groups?.reduce((t, g) => t + g.lines.length, 0) ?? 0;
  const draft = useMemo(() => savedDraft(), []);
  const problem = error ?? (past ? null : stock.error);
  return (
    <>
      <div className="page-head">
        <div>
          <h1>Purchasing</h1>
          <p className="sub">{result ? <>{plural(result.data.count, "delivery", "deliveries")} booked in{result.source !== "sample" && <>, updated {ago(result.fetchedAt)}</>}</> : problem ? "Nothing to show" : "Loading…"}</p>
        </div>
        <Link className="btn primary" to="/purchasing/new">{draft?.lines.length ? "Carry on booking in" : "Book in a delivery"}</Link>
      </div>
      <div className="controls">
        <div className="seg" role="group" aria-label="Show">
          <button aria-pressed={!past} onClick={() => setParams({}, { replace: true })}>To order{groups && <span className="num"> {n}</span>}</button>
          <button aria-pressed={past} onClick={() => setParams({ show: "deliveries" }, { replace: true })}>Deliveries</button>
          <Marker />
        </div>
      </div>
      <Unroll byItself open={!!problem}><div className="error" role="alert">{problem}{result && " This is the last copy saved on this device."}</div></Unroll>
      {past ? result && <Deliveries data={result.data} more={() => void refresh(true)} changed={() => { void refresh(); void stock.refresh(); }} />
        : groups && result ? <ToOrder groups={groups} data={result.data} changed={() => void refresh()} />
        : !problem && <div role="status"><span className="sr-only">Loading…</span><div className="skeleton" style={{ height: 220 }} /></div>}
    </>
  );
}

/** Amounts changed on the lists, kept while the app is open: a look at Stock doesn't lose them. */
let amounts: Record<string, string> = {};

function ToOrder({ groups, data, changed }: { groups: OrderGroup[]; data: Buying; changed: () => void }) {
  const [typed, setAll] = useState(amounts), [moved, setMoved] = useState<{ title: string; to: string } | null>(null);
  const setTyped = (next: Record<string, string>) => { amounts = next; setAll(next); };
  const said = useRef<HTMLParagraphElement>(null);
  useEffect(() => { if (moved) said.current?.focus(); }, [moved]);
  if (!groups.length) return <p className="empty">Nothing to order. Products come here when they're low or out and have sold online in the last 8 weeks.</p>;
  return (
    <>
      {moved && <p ref={said} tabIndex={-1} className="success moved" role="status">{moved.title} is now on the list for {moved.to}.</p>}
      <div className="buying">{groups.map((g) => <Group key={g.supplier?.id ?? "none"} g={g} typed={typed} setTyped={setTyped} suppliers={data.suppliers.map((s) => s.name)} changed={(m) => { setMoved(m); changed(); }} />)}</div>
    </>
  );
}

type Moved = (m: { title: string; to: string }) => void;
function Group({ g, typed, setTyped, suppliers, changed }: { g: OrderGroup; typed: Record<string, string>; setTyped: (t: Record<string, string>) => void; suppliers: string[]; changed: Moved }) {
  const [moving, setMoving] = useState<string | null>(null), [said, setSaid] = useState<string | null>(null), [printing, setPrinting] = useState(false);
  /** null = not a whole number; empty or 0 = not this time */
  const qty = (id: string, suggested: number) => { const t = typed[id]?.trim(); return t === undefined ? suggested : t === "" ? 0 : /^\d{1,6}$/.test(t) ? Number(t) : null; };
  const all = g.lines.map((line) => ({ line, qty: qty(line.option.id, line.suggested) })), bad = all.filter((l) => l.qty === null).length;
  const lines = all.map((l) => ({ ...l, qty: l.qty ?? 0 })), some = !bad && lines.some((l) => l.qty > 0);
  const id = `o-${g.supplier?.id ?? "none"}`, name = g.supplier?.name ?? "No supplier yet";
  const share = async () => {
    const text = orderText(lines);
    try {
      if (typeof navigator.share === "function") { await navigator.share({ title: `Order for ${name}`, text }); setSaid(null); }
      else { await navigator.clipboard.writeText(text); setSaid("Copied. Paste it into a message or an email."); }
    } catch (e) { if ((e as Error).name !== "AbortError") setSaid("Couldn't share it. Print it or save it as a PDF instead."); }
  };
  useEffect(() => {
    if (!printing) return;
    const done = () => setPrinting(false);
    window.addEventListener("afterprint", done, { once: true });
    printPage();
    return () => window.removeEventListener("afterprint", done);
  }, [printing]);
  return (
    <section className="part" aria-labelledby={id} data-printing={printing || undefined}>
      <p className="on-paper-only">Order from {SHOP_NAME}, {rangeWords(londonToday(), londonToday())}</p>
      <div className="part-head"><h2 id={id}>{name} <span className="muted num">{g.lines.length}</span></h2></div>
      {!g.supplier && <p className="note">Say who each one comes from and it moves to that supplier's list.</p>}
      <ul className="order-list">
        {lines.map(({ line: l, qty: q }) => (
          <li key={l.option.id} data-none={q === 0 || undefined}>
            <span className="row-main">
              <span className="item-title">{l.product.title}{l.option.title && `, ${l.option.title}`}</span>
              <span className="note">{(l.option.onHand ?? 0) <= 0 ? "Out of stock" : `${l.option.onHand!.toLocaleString("en-GB")} left`}, {l.option.sold.toLocaleString("en-GB")} sold online in 8 weeks{l.pack > 1 && `. Comes in packs of ${l.pack}${q > 0 && q % l.pack === 0 ? `, so ${plural(q / l.pack, "pack")}` : ""}`}</span>
              {l.option.sku && <span className="on-paper-only">{l.option.sku}</span>}
              {!g.supplier || moving === l.option.id ? <PickSupplier product={l.product} suppliers={suppliers} changed={(m) => { setMoving(null); changed(m); }} />
                : <button className="btn small ghost" aria-label={`Change supplier of ${nameOf(l.product, l.option)}`} onClick={() => setMoving(l.option.id)}>Change supplier</button>}
            </span>
            <span className="qty">
              <input className="input num" aria-label={`How many ${nameOf(l.product, l.option)}`} inputMode="numeric" aria-invalid={qty(l.option.id, l.suggested) === null || undefined} autoComplete="off" value={typed[l.option.id] ?? String(l.suggested)} onFocus={(e) => e.target.select()} onChange={(e) => setTyped({ ...typed, [l.option.id]: e.target.value })} />
              <b className="on-paper num" aria-hidden="true">{q}</b></span>
          </li>
        ))}
      </ul>
      {bad > 0 && <p className="error" role="alert">{bad === 1 ? "One amount isn't a whole number." : `${bad} amounts aren't whole numbers.`} Put that right to share or print the list.</p>}
      <div className="actions">
        <button className="btn" disabled={!some} onClick={() => void share()}>Share the list</button>
        <button className="btn" disabled={!some} onClick={() => setPrinting(true)}>Print or save as PDF</button>
      </div>
      {said && <p className="note" role="status">{said}</p>}
    </section>
  );
}

function PickSupplier({ product, suppliers, changed }: { product: Product; suppliers: string[]; changed: Moved }) {
  const [name, setName] = useState(""), [busy, setBusy] = useState(false), [error, setError] = useState(false), online = useCanSave();
  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setBusy(true); setError(false);
    try { const s = await source.setSupplier(product.id, name); changed({ title: product.title, to: s.name ?? name.trim() }); } catch { setError(true); } finally { setBusy(false); }
  };
  return (
    <form className="pick-supplier" onSubmit={(e) => void save(e)}>
      <SupplierInput label={`Supplier of ${product.title}`} hidden value={name} onChange={setName} suppliers={suppliers} />
      <button className="btn small" disabled={!name.trim() || busy || !online}>{busy ? "Saving…" : "Set"}</button>
      {error && <p className="error" role="alert">Couldn't save it. Try again.</p>}
    </form>
  );
}

let lists = 0;
/** Type a few letters, pick one, or type a new name. The browser's own list, so it works the same on every device. */
export function SupplierInput({ label, hidden = false, value, onChange, suppliers }: { label: string; hidden?: boolean; value: string; onChange: (v: string) => void; suppliers: string[] }) {
  const [id] = useState(() => `suppliers-${++lists}`);
  return (
    <div className="field">
      <label htmlFor={`${id}-in`} className={hidden ? "sr-only" : undefined}>{label}</label>
      <input id={`${id}-in`} className="input" list={id} maxLength={80} autoComplete="off" placeholder={hidden ? "Supplier" : undefined} value={value} onChange={(e) => onChange(e.target.value)} />
      <datalist id={id}>{suppliers.map((s) => <option key={s} value={s} />)}</datalist>
    </div>
  );
}

export const STOCK_SAID: Record<StockSaid, string> = {
  added: "added to stock", on_shelf: "already on the shelf, so stock stayed the same", counted_since: "counted since it came, so stock stayed the same",
  not_counted: "never counted, so there's no stock number to add to yet", not_tracked: "stock isn't tracked",
};

function Deliveries({ data, more, changed }: { data: Buying; more: () => void; changed: () => void }) {
  if (!data.deliveries.length) return <p className="empty">No deliveries yet. Book one in, or an old invoice to start your costs off.</p>;
  return (
    <div className="part">
      <div className="rows deliveries">{data.deliveries.map((d) => <OneDelivery key={d.id} d={d} changed={changed} />)}</div>
      {data.count > data.deliveries.length && <div className="actions"><p className="note">Showing {data.deliveries.length.toLocaleString("en-GB")} of {data.count.toLocaleString("en-GB")}.</p><button className="btn" onClick={more}>Show more</button></div>}
    </div>
  );
}

function OneDelivery({ d, changed }: { d: Delivery; changed: () => void }) {
  const [asking, setAsking] = useState(false), [busy, setBusy] = useState(false), [error, setError] = useState<string | null>(null), online = useCanSave(), top = useRef<HTMLElement>(null);
  const items = d.lines.reduce((n, l) => n + l.packs * l.pack_size, 0), paid = d.lines.reduce((n, l) => n + l.packs * l.pack_pence, 0);
  const undo = async () => {
    setBusy(true); setError(null);
    try { await source.undoDelivery(d.id); setAsking(false); changed(); top.current?.focus(); }
    catch (e) { setError(e instanceof LoadError && e.reached ? "The server wouldn't undo it, so nothing has changed. Try again in a minute." : "Couldn't tell whether that worked. Try again when you're online: undoing twice does no harm."); } finally { setBusy(false); }
  };
  return (
    <details>
      <summary ref={top}>
        <span className="row-main"><span className="item-title">{d.supplier}</span><span className="note">{rangeWords(d.day, d.day)}{d.reference && `, ${d.reference}`}{d.undone_at && ". Undone"}</span></span>
        <span className="row-end"><span className="num">{d.undone_at ? <s>{money(paid)}</s> : money(paid)}</span><span className="note">{plural(items, "item")}</span></span>
      </summary>
      <div className="delivery-more">
        <p className="note">Prices {d.includes_vat ? "include" : "don't include"} VAT.{d.on_shelf && " These were already on the shelf, so stock stayed the same."}{d.by && ` Booked in by ${d.by}.`}</p>
        <ul className="order-list">
          {d.lines.map((l, i) => (
            <li key={i}>
              <span className="row-main"><span>{l.title}</span><span className="note">{l.packs.toLocaleString("en-GB")} × {l.pack_size > 1 ? `pack of ${l.pack_size} at ` : ""}{money(l.pack_pence)}{!["added", "on_shelf"].includes(l.stock) && `. ${STOCK_SAID[l.stock][0]!.toUpperCase()}${STOCK_SAID[l.stock].slice(1)}`}</span></span>
              <span className="row-end"><span className="num">{l.item_pence === null ? "Free" : money(l.item_pence)}</span>{l.item_pence !== null && <span className="note">each before VAT</span>}</span>
            </li>
          ))}
        </ul>
        {!d.undone_at && (asking ? (
          <div className="actions" role="group" aria-label="Undo this delivery?">
            <p className="note">This takes the stock off again and puts the old costs back. The delivery stays in this list, marked as undone.</p>
            <button className="btn primary" disabled={busy || !online} onClick={() => void undo()}>{busy ? "Undoing…" : "Undo this delivery"}</button>
            <button className="btn" disabled={busy} onClick={() => setAsking(false)}>Keep it</button>
          </div>
        ) : <button className="btn small" onClick={() => setAsking(true)}>Undo…</button>)}
        {error && <p className="error" role="alert">{error}</p>}
      </div>
    </details>
  );
}
