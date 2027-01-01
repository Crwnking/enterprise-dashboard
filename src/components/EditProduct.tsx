import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { CATEGORIES, DEPARTMENTS, getCategory } from "../lib/taxonomy";
import { withCategory, withVat, type Catalogue, type Option, type Patch, type Product, type VatChoice } from "../lib/catalogue";
import { plural } from "../lib/format";
import { LoadError } from "../lib/load";
import { source } from "../lib/source";
import { useCanSave } from "../lib/useOnline";
import { Icon } from "./Icon";
import { Marker } from "./Marker";

const RATES = [0, 500, 2000];
const words = (bp: number) => `${bp / 100}%`;

type Refresh = () => Promise<boolean>;
/** What the person sees now goes with each choice, so the server can refuse an old page. */
const choice = (o: Option, category: string, rate: number | null): VatChoice => ({ id: o.id, rate, was: o.vat, sure: o.vatConfirmed, category });

/** Saves, and says how it went. When somebody else changed it first, the newest is read and nothing is saved. */
function useSaving(refresh: Refresh) {
  const [busy, setBusy] = useState(false), [said, setSaid] = useState<{ ok: boolean; text: string } | null>(null);
  const run = async (job: () => Promise<string>) => {
    setBusy(true); setSaid(null);
    try { setSaid({ ok: true, text: await job() }); } catch (e) {
      const code = e instanceof LoadError ? e.code : undefined;
      if (code === "changed") {
        const read = await refresh();
        setSaid({ ok: false, text: `This is already different from what the page showed, so nothing more was saved. ${read ? "It shows the newest now: check it and try again if you need to." : "Press Refresh, then check it and try again."}` });
      } else setSaid({ ok: false, text: code === "not_allowed" ? "You aren't allowed to change this."
        : e instanceof LoadError && e.reached ? "Couldn't save it. Press Refresh and try again." : "Couldn't save it. Check the internet connection and try again." });
    } finally { setBusy(false); }
  };
  return { busy, run, clear: () => setSaid(null),
    note: said && (said.ok ? <p className="note" role="status">{said.text}</p> : <p className="error" role="alert">{said.text}</p>) };
}

/** Choose a product's category and its VAT rate. Kept in this app only: the website and the till aren't changed. */
export function EditProduct({ product: p, patch, refresh }: { product: Product; patch: Patch; refresh: Refresh }) {
  const online = useCanSave(), category = useSaving(refresh), vat = useSaving(refresh);
  const [code, setCode] = useState<string | null>(null), [picked, setPicked] = useState<number | null>(null), [only, setOnly] = useState("");
  /** one option on its own, or all of them */
  const one = p.options.find((o) => o.id === only), mine = one ? [one] : p.options;
  const same = mine.every((o) => o.vat === mine[0]?.vat) ? mine[0]?.vat ?? null : null;
  if (!p.options.length) return null;

  const to = code ?? p.category, rate = picked ?? same, sizes = one ? ` for ${one.title || "this option"}` : mine.length > 1 ? ` for all ${mine.length} options` : "";
  const known = mine.every((o) => o.vat !== null), settled = mine.every((o) => o.vatConfirmed);
  const loses = to !== p.category && p.options.some((o) => !o.vatConfirmed && o.vat !== null);
  const put = (each: (o: Option) => number | null, done = "Saved. This app's profit sums use it from now on.") => vat.run(async () => {
    const items = mine.map((o) => choice(o, p.category, each(o)));
    await source.confirmVat(items); patch((c) => withVat(c, items)); setPicked(null);
    return done;
  });

  return (
    <div className="edit-product">
      <form onSubmit={(e) => { e.preventDefault(); void category.run(async () => {
        const cleared = await source.saveCategory(p.id, to, p.category); patch((c) => withCategory(c, p.id, to)); setCode(null);
        return `Saved in ${getCategory(to).name}.${cleared ? " Its VAT rate followed the old category, so choose it again below." : ""}`;
      }); }}>
        <div className="pick">
          <select className="input" aria-label={`Category of ${p.title}`} value={to} onChange={(e) => { setCode(e.target.value); category.clear(); }}>
            {DEPARTMENTS.filter((d) => d.code !== "00" || p.category === "0000").map((d) => (
              <optgroup key={d.code} label={d.name}>
                {CATEGORIES.filter((c) => c.code.startsWith(d.code) && (c.code !== "0000" || p.category === "0000")).map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}
              </optgroup>
            ))}
          </select>
          <Icon name="open" size={16} />
        </div>
        <button className="btn small" disabled={to === p.category || category.busy || !online}>{category.busy ? "Saving…" : "Save category"}</button>
      </form>
      {loses && <p className="note">Its VAT rate isn't confirmed and followed the old category, so you'll need to choose it again.</p>}
      {category.note}
      {p.options.length > 1 && <div className="pick">
        <select className="input" aria-label={`Which options of ${p.title} the VAT is for`} value={only} onChange={(e) => { setOnly(e.target.value); setPicked(null); vat.clear(); }}>
          <option value="">VAT for all {p.options.length} options</option>
          {p.options.map((o) => <option key={o.id} value={o.id}>{o.title || "Unnamed option"}</option>)}
        </select>
        <Icon name="open" size={16} />
      </div>}
      <div className="edit-vat">
        <div className="seg small" role="group" aria-label={`VAT on ${p.title}`}>
          {RATES.map((v) => <button key={v} type="button" aria-pressed={rate === v} onClick={() => { setPicked(v); vat.clear(); }}>{words(v)} VAT</button>)}
          <Marker />
        </div>
        {rate !== null
          ? <button type="button" className="btn small" disabled={vat.busy || !online || (settled && rate === same)} onClick={() => void put(() => rate)}>
              {vat.busy ? "Saving…" : settled && rate === same ? "Confirmed" : `Confirm ${words(rate)}${sizes}`}</button>
          : known && !settled && <button type="button" className="btn small" disabled={vat.busy || !online} onClick={() => void put((o) => o.vat!)}>
              {vat.busy ? "Saving…" : "Confirm each option's own rate"}</button>}
        {settled && picked === null && <button type="button" className="btn small plain" disabled={vat.busy || !online} onClick={() => void put(() => null, "It's back under VAT to confirm.")}>Not sure any more</button>}
      </div>
      {vat.note}
      <p className="note">{online ? "This changes the dashboard only. The website and the till stay as they are." : "You're offline. Connect to the internet to change these."}</p>
    </div>
  );
}

/** Under "VAT to confirm": a whole category at once. */
export function ConfirmAll(all: { data: Catalogue; patch: Patch; refresh: Refresh }) {
  const [params] = useSearchParams(), code = params.get("category") ?? "";
  if (params.get("show") !== "vat") return null;
  return code ? <WholeCategory key={code} code={code} {...all} /> : <p className="note confirm-all">Choose a category to confirm all its VAT rates together.</p>;
}
function WholeCategory({ code, data, patch, refresh }: { code: string; data: Catalogue; patch: Patch; refresh: Refresh }) {
  const online = useCanSave(), saving = useSaving(refresh), [asking, setAsking] = useState(false), /** stays until it has worked */ [undo, setUndo] = useState<VatChoice[] | null>(null);

  const name = CATEGORIES.find((c) => c.code === code)?.name ?? DEPARTMENTS.find((d) => d.code === code)?.name ?? "this category";
  const products = data.products.filter((p) => p.category === code || p.category.slice(0, 2) === code);
  const left = products.flatMap((p) => p.options.filter((o) => o.vat !== null && !o.vatConfirmed).map((o) => ({ ...o, category: p.category }))), of = products.filter((p) => p.options.some((o) => o.vat !== null && !o.vatConfirmed)).length;
  if (!left.length && !undo) return saving.note && <div className="notice edit confirm-all">{saving.note}</div>;
  const rates = [...new Set(left.map((o) => o.vat!))].sort((a, b) => a - b).map((v) => `${left.filter((o) => o.vat === v).length.toLocaleString("en-GB")} at ${words(v)}`).join(", ");
  const save = () => saving.run(async () => {
    const items = left.map((o) => choice(o, o.category, o.vat!));
    setAsking(false); await source.confirmVat(items); patch((c) => withVat(c, items));
    setUndo(items.map((i) => ({ ...i, rate: null, was: i.rate, sure: true })));
    return `Confirmed ${plural(items.length, "VAT rate")} in ${name}.`;
  });
  const takeBack = (back: VatChoice[]) => saving.run(async () => {
    await source.confirmVat(back); patch((c) => withVat(c, back)); setUndo(null);
    return `Undone. ${plural(back.length, "rate")} in ${name} ${back.length === 1 ? "is" : "are"} back under VAT to confirm.`;
  });
  return (
    <div className="notice edit confirm-all" role="group" aria-label={`VAT rates in ${name}`}>
      {left.length > 0 && <p><strong>{name}:</strong> {plural(left.length, "rate")} to confirm on {plural(of, "product")}, {rates}. This is the whole category, whatever is typed in the search.</p>}
      <div className="actions">
        {asking ? <>
          <button className="btn small primary" disabled={saving.busy || !online} onClick={() => void save()}>{`Yes, confirm ${left.length.toLocaleString("en-GB")}`}</button>
          <button className="btn small" disabled={saving.busy} onClick={() => setAsking(false)}>Cancel</button>
        </> : left.length > 0 && <button className="btn small" disabled={saving.busy || !online} onClick={() => { saving.clear(); setAsking(true); }}>{saving.busy ? "Saving…" : "Confirm all of them"}</button>}
        {undo && !asking && <button className="btn small" disabled={saving.busy || !online} onClick={() => void takeBack(undo)}>Undo the last {plural(undo.length, "rate")}</button>}
      </div>
      {saving.note}
    </div>
  );
}
