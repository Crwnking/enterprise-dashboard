import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { getCategory } from "../lib/taxonomy";
import { barcodeReader, cameraAllowed, type Reader, type Trouble } from "../lib/camera";
import type { Catalogue, Counted } from "../lib/catalogue";
import { money, plural } from "../lib/format";
import { moving } from "../lib/motion";
import { nameOf } from "../lib/purchasing";
import { picksOf, withCode, type Pick } from "../lib/scan";
import { Thumb } from "../components/Browse";
import { CataloguePage } from "../components/CataloguePage";
import { CountForm } from "../components/CountForm";
import { FindProduct } from "../components/FindProduct";
import { Choices, troubleWords, Viewfinder } from "../components/Viewfinder";

function Found({ pick, data, counted }: { pick: Pick; data: Catalogue; counted: (id: string, kept: Counted) => void }) {
  const { product, option } = pick;
  return (
    <>
      <div className="scan-item">
        <Thumb src={product.image} />
        <div className="row-main">
          <h2>{nameOf(product, option)}</h2>
          <p className="note">{[product.brand, getCategory(product.category).name].filter(Boolean).join(", ")}</p>
        </div>
      </div>
      <dl className="facts">
        <div><dt>Price</dt><dd>{option.price === null ? "Not set" : money(option.price)}</dd></div>
        <div><dt>Left</dt><dd>{!option.tracked ? "Not tracked" : option.onHand === null ? "No stock number" : option.onHand.toLocaleString("en-GB")}</dd></div>
      </dl>
      {option.tracked && <CountForm option={option} name={nameOf(product, option)} location={data.location} onSaved={(kept) => counted(option.id, kept)} />}
      <p><Link to={option.tracked ? `/stock?item=${option.id}` : `/products?item=${product.id}`}>{option.tracked ? "Open in Stock" : "Open in Products"}</Link></p>
    </>
  );
}

/** `chosen`: the item a person picked. Without it the code is looked up on every draw, so a fresh list corrects the answer. */
type Answer = { code: string; chosen: string | null } | null;

function Scanner({ data, counted }: { data: Catalogue; counted: (id: string, kept: Counted) => void }) {
  const picks = useMemo(() => new Map(picksOf(data.products)), [data]);
  /** undefined = still finding out, null = it can't */
  const [reader, setReader] = useState<Reader | null>();
  const [looking, setLooking] = useState(false), [trouble, setTrouble] = useState<Trouble | null>(null), [answer, setAnswer] = useState<Answer>(null);
  const result = useRef<HTMLElement>(null), root = useRef<HTMLDivElement>(null);
  /** With a mouse the box keeps the keyboard, ready for a scanner that types. On a phone that would cover the answer. */
  const [desk] = useState(() => window.matchMedia("(hover: hover)").matches);

  useEffect(() => {
    let gone = false;
    void Promise.all([barcodeReader(), cameraAllowed()]).then(([r, allowed]) => { if (!gone) { setReader(r); setLooking(!!r && allowed); } });
    return () => { gone = true; };
  }, []);
  useEffect(() => {
    if (!answer) return;
    result.current?.scrollIntoView?.({ block: "nearest" });
    // What was pressed has gone, so the keyboard would be nowhere.
    if (document.activeElement === document.body) result.current?.focus({ preventScroll: true });
  }, [answer]);

  const show = (code: string, chosen: string | null = null) => { setLooking(false); setTrouble(null); setAnswer({ code, chosen }); };
  const see = (code: string) => { if (moving()) navigator.vibrate?.(15); show(code); };
  const open = () => { setAnswer(null); setTrouble(null); setLooking(true); };
  const found = useMemo(() => !answer ? [] : answer.chosen ? [picks.get(answer.chosen) ?? []].flat() : withCode(picks.values(), answer.code), [answer, picks]);
  const said = !answer ? "" : found.length === 1 ? `Found ${nameOf(found[0]!.product, found[0]!.option)}` : found.length ? `${plural(found.length, "product")} have ${answer.code}` : `No product has ${answer.code}`;
  /** Ready for the next scan straight after a count, where a scanner types. */
  const [counts, setCounts] = useState(0);
  const shown = useRef("");
  shown.current = found.length === 1 ? found[0]!.option.id : "";
  const saved = (id: string, kept: Counted) => { counted(id, kept); if (shown.current === id) setCounts((n) => n + 1); };
  useEffect(() => {
    // Not while another number is being typed, or the reply came after moving on to something else.
    const box = result.current?.querySelector("input"), at = document.activeElement;
    if (counts && desk && !box?.value && (at === document.body || result.current?.contains(at))) root.current?.querySelector<HTMLInputElement>("#b-find")?.focus();
  }, [counts, desk]);

  return (
    <div ref={root} className="scan">
      <p className="sr-only" role="status">{said}</p>
      {looking && reader
        ? <section className="part first" aria-label="Camera">
            <Viewfinder reader={reader} onCode={see} onTrouble={(t) => { setLooking(false); setTrouble(t); }} />
            <button type="button" className="btn" onClick={() => setLooking(false)}>Close camera</button>
          </section>
        : reader && <button type="button" className="btn primary scan-open" onClick={open}>{answer ? "Scan next" : "Open camera"}</button>}
      {trouble && <p className="error" role="alert">{troubleWords(trouble, "Open camera")}</p>}
      {answer && (
        <section ref={result} tabIndex={-1} className="part first" aria-label="Result">
          {found.length === 1 ? <Found key={found[0]!.option.id} pick={found[0]!} data={data} counted={saved} />
            : found.length ? (
              <>
                <h2>{said}</h2>
                <p className="note">Check the packet and choose the right one.</p>
                <Choices found={found} onPick={(p) => show(answer.code, p.option.id)} />
              </>
            ) : (
              <div>
                <h2>{said}</h2>
                <p className="note">Its barcode may be missing or wrong on the website. Find it by name below.</p>
              </div>
            )}
        </section>
      )}
      <section className="part first" aria-label="Find a product">
        <FindProduct label={reader ? "Or type it" : "Find a product"} picks={picks} stay={desk} onPick={(p) => show(nameOf(p.product, p.option), p.option.id)} onMiss={see} />
        <p className="note">{reader === null && !trouble ? "This device can't read barcodes with its camera. " : ""}A scanner that plugs in works here too: click the box, then scan.</p>
      </section>
    </div>
  );
}

export function Scan() {
  return (
    <CataloguePage title="Scan" sub={() => "Find a product by its barcode, then count it"}>
      {(data, counted) => <Scanner data={data} counted={counted} />}
    </CataloguePage>
  );
}
