import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { useLocation, useSearchParams } from "react-router-dom";
import { getCategory } from "../lib/taxonomy";
import { bestSellerOut, needsReorder, stockState, type Catalogue, type Counted, type Option, type Product, type StockState } from "../lib/catalogue";
import { ago, money, plural, showMore } from "../lib/format";
import { EASE_OUT, moving } from "../lib/motion";
import { nameOf } from "../lib/purchasing";
import { picksOf, type Pick } from "../lib/scan";
import { Browse, OPENED, Thumb, type BrowseRow, type Filter } from "../components/Browse";
import { CataloguePage } from "../components/CataloguePage";
import { CountForm } from "../components/CountForm";
import { Icon } from "../components/Icon";
import { Unroll } from "../components/Unroll";
import { ScanHere } from "../components/Viewfinder";

interface Row extends BrowseRow { product: Product; option: Option; state: StockState }

const WORDS: Record<StockState, string> = { out: "Out", low: "Low", ok: "In stock", not_counted: "No stock number", untracked: "Not tracked" };
const TONE: Record<StockState, string> = { out: "bad", low: "warn", ok: "", not_counted: "", untracked: "" };

const FILTERS: Filter<Row>[] = [
  { id: "all", label: "All", test: () => true },
  { id: "reorder", label: "To order", test: (r) => needsReorder(r.option) },
  { id: "out", label: "Out", test: (r) => r.state === "out" },
  { id: "best", label: "Best sellers out", test: (r) => bestSellerOut(r.option), rare: true },
  { id: "low", label: "Low", test: (r) => r.state === "low" },
  { id: "unchecked", label: "Never counted", test: (r) => r.option.tracked && !r.option.counted },
  { id: "not_counted", label: "No stock number", test: (r) => r.state === "not_counted", rare: true },
];

/** The number on a row. When it changes, the old one rolls out and the new one in: upwards for more, downwards for fewer. */
function Rolling({ n }: { n: number }) {
  const self = useRef<HTMLSpanElement>(null), before = useRef(n), running = useRef<Animation | null>(null);
  useLayoutEffect(() => {
    const el = self.current!, old = before.current;
    before.current = n;
    if (old === n || !moving() || !el.animate) return;
    running.current?.cancel();
    const from = n > old ? 100 : -100;
    // styles.css shows data-was beside the new number while it is there, so it is never part of the text.
    el.dataset.was = old.toLocaleString("en-GB");
    el.style.setProperty("--was-at", `${-from}%`);
    const run = running.current = el.animate({ transform: [`translateY(${from}%)`, "none"] }, { duration: 260, easing: EASE_OUT });
    run.onfinish = () => { delete el.dataset.was; };
  }, [n]);
  return <span className="num"><span ref={self} className="roll">{n.toLocaleString("en-GB")}</span></span>;
}

/**
 * Each row can be settled where it is: count it, then copy the number to the website or the till. The number shown is today's,
 * not the one from when the difference was found, so the advice stays right after a count.
 * There is one stock location. With a second, compare only the one the website sells from.
 */
function Clashes({ data, rows, counted }: { data: Catalogue; rows: Row[]; counted: (id: string, kept: Counted) => void }) {
  const [limit, setLimit] = useState(5);
  const [open, setOpen] = useState<number | null>(null);
  /** What the server answered to the counts saved here. Only that says for sure whether the website changes by itself. */
  const [answers, setAnswers] = useState<Record<string, Counted>>({});
  if (!data.clashes.length) return null;
  return (
    <section className="notice clashes" aria-labelledby="clashes">
      <h2 id="clashes">Stock numbers that don't match</h2>
      <p className="note">Tap one to settle it. It leaves this list a few minutes after both numbers match.</p>
      <ul className="items" aria-labelledby="clashes">
        {data.clashes.slice(0, limit).map((c) => {
          const r = rows.find((x) => x.option.id === c.option);
          const other = `the ${c.channel}`;
          // A product no longer on sale isn't in the list, but it can still be counted here.
          const option: Option = r?.option ?? { id: c.option, title: "", sku: "", price: null, vat: null, vatNote: null, vatConfirmed: false, tracked: true, min: null, onHand: c.ours, barcodes: [], sold: 0, counted: null };
          const name = r ? nameOf(r.product, r.option) : c.name ?? "A product no longer on sale";
          const counting = answers[c.option], answer = counting && Date.parse(counting.at) > Date.parse(c.at) ? counting : undefined;
          const here = r ? r.option.onHand : answer?.onHand ?? c.ours;
          const words = (
            <>
              <Thumb src={r?.product.image ?? null} />
              <span className="item-main">
                <span className="item-title">{r ? `${r.product.title}${r.option.title ? `, ${r.option.title}` : ""}` : name}</span>
                <span className="muted small">
                  {!r && c.name && "Not on sale now. "}Here {here?.toLocaleString("en-GB") ?? "no number"}, {c.channel} {c.theirs?.toLocaleString("en-GB") ?? "no number"}{(c.theirs ?? 0) < 0 && " (sold more than it had)"}, found {ago(c.at)}
                </span>
              </span>
            </>
          );
          if (!r && !c.name) return <li key={c.id}><div className="item">{words}</div></li>;
          const recounted = option.counted !== null && Date.parse(option.counted) > Date.parse(c.at);
          return (
            <li key={c.id}>
              <button className="item" aria-expanded={open === c.id} onClick={() => setOpen(open === c.id ? null : c.id)}>
                {words}<span className="turn"><Icon name="open" size={18} /></span>
              </button>
              <Unroll open={open === c.id}>
                <div className="item-more">
                  <p>
                    {here === c.theirs ? <>Both say <strong>{here}</strong> now, so there is nothing more to do.</>
                      : answer?.sent && c.channel === "website" ? <>Counted. The website changes to <strong>{here}</strong> by itself in a few minutes. Don't type it in there too.</>
                      : answer || (recounted && c.channel === "till") ? <>Now open this product on {other} and set its stock to <strong>{here}</strong>.</>
                      : recounted ? <>It was counted {ago(option.counted!)}. If it's still here in 20 minutes, count it again. Then this says what to do on {other}.</>
                      : <>First count it and save the number. Then this says what to do on {other}.</>}
                  </p>
                  <CountForm option={option} name={name} location={data.location} settling onSaved={(kept) => { setAnswers((a) => ({ ...a, [c.option]: kept })); counted(c.option, kept); }} />
                </div>
              </Unroll>
            </li>
          );
        })}
      </ul>
      {data.clashes.length > limit && <button className="btn small" onClick={() => setLimit(limit + 20)}>{showMore(20, data.clashes.length - limit)}</button>}
    </section>
  );
}

function List({ data, counted }: { data: Catalogue; counted: (id: string, kept: Counted) => void }) {
  const rows = useMemo(() => data.products.flatMap((product) => product.options.filter((o) => o.tracked).map((option): Row => ({
    key: option.id, category: product.category, product, option, state: stockState(option),
    hay: [product.title, option.title, product.brand, option.sku, ...option.barcodes].join(" ").toLowerCase(),
  }))), [data]);
  const picks = useMemo(() => new Map(picksOf(data.products)), [data]);
  const [params, setParams] = useSearchParams(), { state } = useLocation();
  const [scans, setScans] = useState(0);
  /** As /stock?item= does, with no filter, category or search to hide it. Back closes it, as after a tap. */
  const open = ({ product, option }: Pick) => {
    const name = nameOf(product, option), already = params.has("item");
    if (!option.tracked) return `${name}: its stock isn't tracked.`;
    setParams({ item: option.id }, { replace: already, state: already ? state : OPENED });
    setScans((n) => n + 1);
    return `Opened ${name}.`;
  };
  return (
    <>
      <Clashes data={data} rows={rows} counted={counted} />
      <ScanHere picks={picks} onPick={open} />
      <Browse scanned={scans} rows={rows} filters={FILTERS} noun="item"
        columns={["Category", "Price", "In stock"]}
        face={({ product, option }) => ({ image: product.image, name: product.title, sub: [option.title, product.brand].filter(Boolean).join(", ") })}
        cells={({ product, option, state }) => (
          <>
            <span className="cell muted small">{getCategory(product.category).name}</span>
            <span className="cell end">{option.price === null ? "Not set" : money(option.price)}</span>
            <span className="item-end">
              {state === "ok" ? <span className="sr-only">In stock</span> : <span className={`tag ${TONE[state]}`}>{WORDS[state]}</span>}
              {option.onHand !== null && <Rolling n={option.onHand} />}
            </span>
          </>
        )}
        detail={({ product, option }) => (
          <>
            <CountForm option={option} name={nameOf(product, option)} location={data.location} onSaved={(kept) => counted(option.id, kept)} />
            <dl className="facts">
              <div><dt>Last counted</dt><dd>{option.counted ? ago(option.counted) : "Never. It started from the website's number."}</dd></div>
              <div><dt>Sold online, last 8 weeks</dt><dd>{option.sold.toLocaleString("en-GB").replace(/^0$/, "None")}</dd></div>
              <div><dt>Price</dt><dd>{option.price === null ? "Not set" : money(option.price)}</dd></div>
              <div><dt>Category</dt><dd>{getCategory(product.category).name}</dd></div>
              <div><dt>Product code</dt><dd>{option.sku || "None"}</dd></div>
              <div><dt>Barcode</dt><dd>{option.barcodes.join(", ") || "None"}</dd></div>
            </dl>
          </>
        )} />
    </>
  );
}

export function Stock() {
  return (
    <CataloguePage title="Stock" sub={(c) => `${plural(c.products.reduce((n, p) => n + p.options.filter((o) => o.tracked).length, 0), "item")} tracked`}>
      {(data, counted) => <List data={data} counted={counted} />}
    </CataloguePage>
  );
}
