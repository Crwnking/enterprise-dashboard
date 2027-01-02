import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { saveDraft, savedDraft } from "../lib/draft";
import { useCatalogue } from "../lib/catalogue";
import { money, plural } from "../lib/format";
import { londonToday } from "../lib/home";
import { LoadError } from "../lib/load";
import { already, costOf, EARLIEST, margin, missing, nameOf, newDraft, pence, whole, worry, wrongBox, type Draft, type DraftLine, type Saved, type StockSaid } from "../lib/purchasing";
import { rangeWords } from "../lib/sales";
import { picksOf, type Pick } from "../lib/scan";
import { source } from "../lib/source";
import { useCanSave } from "../lib/useOnline";
import { Thumb } from "../components/Browse";
import { FindProduct } from "../components/FindProduct";
import { Icon } from "../components/Icon";
import { Unroll } from "../components/Unroll";
import { ScanHere } from "../components/Viewfinder";
import { STOCK_SAID, SupplierInput, usePurchasing } from "./Purchasing";

/** One screen for a delivery and what it cost. What is typed stays on this device until it's saved. */
export function BookIn() {
  const stock = useCatalogue(), buying = usePurchasing(500), online = useCanSave();
  const [d, setD] = useState<Draft>(() => ({ ...newDraft(), ...savedDraft() }));
  const [busy, setBusy] = useState(false), [error, setError] = useState<string | null>(null), [asked, setAsked] = useState(false), [clearing, setClearing] = useState(false),
    /** an earlier try was saved with other lines */ [clash, setClash] = useState(false), /** counted the day it came: only a person knows whether the count had these in it */ [sameDay, setSameDay] = useState<string[]>(() => Object.keys(d.counted)), [saved, setSaved] = useState<{ said: Saved; supplier: string; /** a line had a price, so a cost came with it */ priced: boolean } | null>(null);
  const done = useRef<HTMLHeadingElement>(null);
  const change = (next: Partial<Draft>) => {
    setError(null); setClash(false);
    if (next.day !== undefined) { setSameDay([]); next = { ...next, counted: {} }; }   // also when it is cleared: the question is about that day
    setD((was) => ({ ...was, ...next }));
  };
  useEffect(() => { if (!saved) saveDraft(d.lines.length || d.supplier || d.reference ? d : null); }, [d, saved]);
  useEffect(() => { if (saved) { document.documentElement.scrollTop = 0; done.current?.focus({ preventScroll: true }); } }, [saved]);

  const products = stock.result?.data.products, data = buying.result?.data;
  const options = useMemo(() => new Map(picksOf(products)), [products]);
  const supplier = data?.suppliers.find((s) => s.name.toLowerCase() === d.supplier.trim().replace(/\s+/g, " ").toLowerCase());

  // The supplier's usual VAT switch, also when the list arrives after the name, until someone sets it by hand.
  const usual = supplier?.includes_vat ?? false;
  useEffect(() => { if (data && !d.vat_set && !d.vat_held && d.includes_vat !== usual) setD((was) => ({ ...was, includes_vat: usual })); }, [data, d.vat_set, d.vat_held, d.includes_vat, usual]);
  const add = (p: Pick) => {
    const size = data?.packs.find((x) => x.option === p.option.id && x.supplier === supplier?.id)?.size ?? 1;
    change({ lines: [...d.lines, { key: crypto.randomUUID(), option: p.option.id, packs: "1", size: String(size), price: "", vat: null }] });
  };
  const line = (key: string, next: Partial<DraftLine>) => change({ lines: d.lines.map((l) => (l.key === key ? { ...l, ...next } : l)) });

  const asking = d.on_shelf ? [] : sameDay.filter((o) => d.lines.some((l) => l.option === o)), wrong = missing(d, options) ?? (asking.some((o) => d.counted[o] === undefined) ? "Say whether your count had these goods in it, where it's asked." : null);
  const total = d.lines.reduce((n, l) => n + (wrongBox(l) ? 0 : whole(l.packs)! * pence(l.price)!), 0), before = data && already(d, data);
  const save = async (replacing = false) => {
    setAsked(true);
    if (wrong) return setError(null);
    setBusy(true); setError(null); setClash(false);
    let mine: Draft = { ...d, vat_held: true };
    setD(mine);
    try {
      if (replacing) { await source.undoDelivery(mine.id); mine = { ...mine, id: crypto.randomUUID() }; setD(mine); }
      const said = await source.saveDelivery(mine, products ?? []);
      if (said.undone) {
        setD({ ...mine, id: crypto.randomUUID() });
        return setError("This one was saved before, and then undone. If it should be booked in, press Save delivery again.");
      }
      saveDraft(null); setSaved({ said, supplier: mine.supplier.trim(), priced: mine.lines.some((l) => (pence(l.price) ?? 0) > 0) });
      void stock.refresh(); void buying.refresh();
    } catch (e) {
      if (e instanceof LoadError && e.code === "saved_before") {
        setClash(true);
        setError("An earlier try did get saved, without your latest changes. Replace it, so it isn't booked in twice.");
        void buying.refresh();
      } else if (e instanceof LoadError && e.code === "counted_that_day") {
        setSameDay((was) => [...new Set([...was, ...(JSON.parse(e.detail ?? "[]") as string[])])]);
        setError("Something here was counted on the day it came. Say under each one whether your count had these goods in it, then save.");
      } else setError(e instanceof LoadError && e.reached ? "The server wouldn't save it. Check each line, then try again. What you typed is kept on this device."
        : "Couldn't reach the server. What you typed is kept on this device. Try again when you're back online: it can't be saved twice.");
    } finally { setBusy(false); }
  };

  if (saved) {
    const others = (Object.entries(saved.said.stock) as [StockSaid, number][]).filter(([k]) => k !== "added");
    return (
      <>
        <div className="page-head"><h1 ref={done} tabIndex={-1}>Booked in</h1></div>
        <p>{plural(saved.said.items, "item")} from {saved.supplier}.{saved.said.stock.added ? <> Stock went up for {plural(saved.said.stock.added, "product")}.</> : null}{!saved.said.kept && saved.priced && " The costs are up to date."}</p>
        {(saved.said.stock.added ?? 0) > 0 && <p className="note">If “One stock count” is on, on the Sync page, the website goes up by itself, so don't type it in there too. If it's off, add it there as well.</p>}
        {saved.said.kept > 0 && <p className="note">{plural(saved.said.kept, "product")}: the cost now stays as it was, because it was set for a later day. This invoice's cost counts for sales before that.</p>}
        {others.map(([k, n]) => <p key={k} className="note">{plural(n, "product")}: {STOCK_SAID[k]}.</p>)}
        <div className="actions">
          <button className="btn primary" onClick={() => { setD(newDraft()); setSaved(null); setAsked(false); setSameDay([]); }}>Book in another</button>
          <Link className="btn" to="/purchasing?show=deliveries">See deliveries</Link>
        </div>
      </>
    );
  }
  return (
    <>
      <Link className="btn small back" to="/purchasing"><Icon name="left" size={16} /> Purchasing</Link>
      <div className="page-head"><h1>Book in a delivery</h1></div>
      <Unroll byItself open={!!stock.error && !products}><div className="error" role="alert">{stock.error}</div></Unroll>
      <fieldset className="book-in" disabled={busy}>
        <section className="part first" aria-label="The delivery">
          <SupplierInput label="Who it came from" value={d.supplier} onChange={(name) => change({ supplier: name, vat_held: false })} suppliers={data?.suppliers.map((s) => s.name) ?? []} />
          <div className="pair">
            <div className="field"><label htmlFor="b-day">Day it came</label><input id="b-day" className="input" type="date" min={EARLIEST} max={londonToday()} value={d.day} onChange={(e) => change({ day: e.target.value })} /></div>
            <div className="field"><label htmlFor="b-ref">Invoice number, if any</label><input id="b-ref" className="input" maxLength={80} autoComplete="off" value={d.reference} onChange={(e) => change({ reference: e.target.value })} /></div>
          </div>
          {before && <p className="note ask" role="status"><Icon name="alert" size={16} /> {before.reference} from {before.supplier} is already booked in, for {rangeWords(before.day, before.day)}. Saving this counts it twice.</p>}
          <label className="tick-line"><input type="checkbox" checked={d.includes_vat} onChange={(e) => change({ includes_vat: e.target.checked, vat_set: true })} /><span>Prices include VAT<span className="note">Most trade invoices list them without.</span></span></label>
          <label className="tick-line"><input type="checkbox" checked={d.on_shelf} onChange={(e) => change({ on_shelf: e.target.checked })} /><span>Already on the shelf<span className="note">For an old invoice: saves the costs and leaves stock alone.</span></span></label>
        </section>
        <section className="part" aria-labelledby="b-lines">
          <h2 id="b-lines">What came</h2>
          {d.lines.length > 0 && (
            <ul className="book-lines">
              {d.lines.map((l) => <Line key={l.key} l={l} d={d} pick={options.get(l.option)} was={data?.costs[l.option]?.cost ?? null} loading={!products} count={asking.includes(l.option) && d.lines.find((x) => x.option === l.option) === l ? { day: d.day, had: d.counted[l.option], say: (had) => change({ counted: { ...d.counted, [l.option]: had } }) } : null} onChange={(next) => line(l.key, next)} onRemove={() => change({ lines: d.lines.filter((x) => x.key !== l.key) })} />)}
            </ul>
          )}
          <FindProduct picks={options} onPick={add} />
          {/* Gone while saving, so nothing read then is lost; a cleared delivery starts it afresh. */}
          {products && !busy && <ScanHere key={d.id} picks={options} missed=" Nothing was added." onPick={(p) => {
            const name = nameOf(p.product, p.option), had = d.lines.filter((l) => l.option === p.option.id).length;
            add(p);
            return had ? `Added ${name} again. It has ${had + 1} lines on this delivery.` : `Added ${name}.`;
          }} />}
          {(d.lines.length > 0 || d.supplier) && (clearing ? (
            <div className="actions" role="group" aria-label="Start again?">
              <p className="note">This clears everything typed here. Deliveries already saved stay as they are.</p>
              <button className="btn" onClick={() => { setD(newDraft()); setClearing(false); setAsked(false); setError(null); setClash(false); setSameDay([]); document.querySelector<HTMLElement>(".book-in .input")?.focus(); }}>Clear it</button>
              <button className="btn ghost" onClick={() => setClearing(false)}>Keep it</button>
            </div>
          ) : <button className="btn small ghost start-again" onClick={() => setClearing(true)}>Start again…</button>)}
        </section>
      </fieldset>
      <div className="save-bar">
        <p className="num"><b>{money(total)}</b> <span className="muted">{d.includes_vat ? "with VAT" : "before VAT"}, {plural(d.lines.length, "line")}</span></p>
        <button className="btn primary" disabled={busy || !online || !products} onClick={() => void save(clash)}>{busy ? "Saving…" : clash ? "Replace the earlier one" : "Save delivery"}</button>
        {!online && <p className="note">You're offline. This stays on the device until you can save it.</p>}
        {asked && wrong && !error && <p className="error" role="alert">{wrong}</p>}
        {error && <p className="error" role="alert">{error}</p>}
      </div>
    </>
  );
}

function Line({ l, d, pick, was, loading, count, onChange, onRemove }: { count: { day: string; had: boolean | undefined; say: (had: boolean) => void } | null; l: DraftLine; d: Draft; pick: Pick | undefined; was: number | null; loading: boolean; onChange: (next: Partial<DraftLine>) => void; onRemove: () => void }) {
  if (!pick) return <li><span className="item-title">{loading ? "Loading…" : "A product no longer on sale"}</span>{!loading && <button className="btn small" onClick={onRemove}>Take it off</button>}</li>;
  const { product, option } = pick, name = nameOf(product, option), c = costOf(d, option), m = c?.item ? margin(option, c.item) : null, ask = c?.item ? worry(option, c.item, was) : null;
  const twice = d.lines.filter((x) => x.option === l.option).length > 1, mine = wrongBox(l), touched = l.price.trim() || whole(l.packs) === null || whole(l.size) === null;
  const box = (key: "packs" | "size" | "price", label: string, bad: boolean, hint: string) => (
    <label className="field"><span>{label}</span>
      <input className="input num" inputMode={key === "price" ? "decimal" : "numeric"} autoComplete="off" aria-label={`${label}, ${name}`} aria-invalid={bad || undefined} placeholder={hint} value={l[key]} onFocus={(e) => e.target.select()} onChange={(e) => onChange({ [key]: e.target.value })} />
    </label>
  );
  return (
    <li>
      <div className="line-head"><Thumb src={product.image} /><span className="item-title">{name}</span>
        <button className="icon-btn plain" aria-label={`Take ${name} off`} onClick={onRemove}><Icon name="close" size={18} /></button></div>
      <div className="line-boxes">
        {box("packs", "Packs", !!l.packs && whole(l.packs) === null, "")}
        {box("size", "Items in a pack", !!l.size && whole(l.size) === null, "")}
        {box("price", "Price for a pack", !!l.price && pence(l.price) === null, "£")}
      </div>
      {d.includes_vat && (c?.needsVat || l.vat !== null) ? (
        <div className="seg small" role="group" aria-label={`VAT on ${name}`}>
          {[0, 500, 2000].map((v) => <button key={v} type="button" aria-pressed={l.vat === v} onClick={() => onChange({ vat: v })}>{v / 100}% VAT</button>)}
        </div>
      ) : null}
      <p className="note line-cost" role="status">
        {mine ? (touched ? mine : "Add the price to see the cost.") : !c ? "This product is on the list twice. Finish its other line to see the cost." : c.needsVat ? "This product has no VAT rate yet. Which was charged?"
          : c.free ? `${plural(c.items, "item")}, free. The cost stays as it was.`
          : <>{plural(c.items, "item")}{twice && " over its lines"}, <b className="num">{money(c.item!)}</b> each without VAT{was !== null && <>, last time {money(was)}</>}{m !== null && m >= 0 && <>. Margin {m}%</>}</>}
      </p>
      {count && (
        <div className="field" role="group" aria-label={`Your count of ${name}`}>
          <span>{option.counted && londonToday(new Date(option.counted)) === count.day ? "You counted this on" : "Its stock was first recorded on"} {rangeWords(count.day, count.day)}. Did that number have these goods in it?</span>
          <div className="seg small"><button type="button" aria-pressed={count.had === true} onClick={() => count.say(true)}>Yes, already counted</button><button type="button" aria-pressed={count.had === false} onClick={() => count.say(false)}>No, add them</button></div>
        </div>
      )}
      {ask && <p className="note ask"><Icon name="alert" size={16} /> {ask}</p>}
    </li>
  );
}

