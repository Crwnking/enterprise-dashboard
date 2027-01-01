import { useMemo } from "react";
import { categoryPath, getCategory } from "../lib/taxonomy";
import type { Catalogue, Option, Patch, Product } from "../lib/catalogue";
import { money } from "../lib/format";
import { Browse, type BrowseRow, type Filter } from "../components/Browse";
import { CataloguePage } from "../components/CataloguePage";
import { ConfirmAll, EditProduct } from "../components/EditProduct";

interface Row extends BrowseRow { product: Product }

const some = (test: (o: Option) => boolean) => (r: Row) => r.product.options.some(test);
const FILTERS: Filter<Row>[] = [
  { id: "all", label: "All", test: () => true },
  { id: "vat", label: "VAT to confirm", test: some((o) => o.vat !== null && !o.vatConfirmed) },
  { id: "novat", label: "No VAT rate", rare: true, test: some((o) => o.vat === null) },
  { id: "barcode", label: "No barcode", test: some((o) => !o.barcodes.length) },
  { id: "price", label: "No price", test: some((o) => !o.price) },
  { id: "picture", label: "No picture", test: (r) => !r.product.image },
  { id: "category", label: "No category", test: (r) => r.product.category === "0000" },
];

function priceRange(p: Product): string {
  const all = p.options.flatMap((o) => (o.price === null ? [] : [o.price]));
  if (!all.length) return "No price";
  const low = Math.min(...all), high = Math.max(...all);
  return low === high ? money(low) : `${money(low)} to ${money(high)}`;
}

/** Usually one line. Options that differ get a line each kind, saying which they are. */
function vatLines(p: Product): string[] {
  const kinds = new Map<string, string[]>();
  for (const o of p.options) {
    const rate = o.vat === null ? "No rate" : `${o.vat / 100}%`;
    const line = `${rate}, ${o.vatConfirmed ? "confirmed" : o.vat === null ? "to decide" : "to confirm"}.${o.vatNote ? ` ${o.vatNote}` : ""}`;
    kinds.set(line, [...(kinds.get(line) ?? []), o.title]);
  }
  return [...kinds].map(([line, names]) => (kinds.size === 1 ? line : `${names.join(", ")}: ${line}`));
}

function List({ data, patch, refresh }: { data: Catalogue; patch: Patch; refresh: () => Promise<boolean> }) {
  const rows = useMemo(() => data.products.map((product): Row => ({
    key: product.id, category: product.category, product,
    hay: [product.title, product.brand, ...product.options.flatMap((o) => [o.title, o.sku, ...o.barcodes])].join(" ").toLowerCase(),
  })), [data]);
  return (<>
    <ConfirmAll data={data} patch={patch} refresh={refresh} />
    <Browse rows={rows} filters={FILTERS} noun="product"
      columns={["Category", "Options", "Price"]}
      face={({ product: p }) => ({ image: p.image, name: p.title, sub: p.options.length > 1
        // the wide list has a column for this
        ? <>{p.brand}<span className="narrow-only">{p.brand && ", "}{p.options.length} options</span></> : p.brand })}
      cells={({ product: p }) => (
        <>
          <span className="cell muted small">{getCategory(p.category).name}</span>
          <span className="cell end">{p.options.length}</span>
          <span className="item-end"><span className="num">{priceRange(p)}</span></span>
        </>
      )}
      detail={({ product: p }) => (
        <>
          <dl className="facts">
            <div><dt>Category</dt><dd>{categoryPath(p.category)}</dd></div>
            <div><dt>VAT</dt><dd>{vatLines(p).map((l) => <span className="fact-line" key={l}>{l}</span>)}</dd></div>
          </dl>
          <EditProduct key={p.id} product={p} patch={patch} refresh={refresh} />
          <div className="table-wrap" tabIndex={0} role="region" aria-label={`Options of ${p.title}`}>
            <table>
              <thead><tr><th>Option</th><th>Price</th><th>Stock</th><th>Code</th><th>Barcode</th></tr></thead>
              <tbody>
                {p.options.map((o) => (
                  <tr key={o.id}>
                    <td>{o.title || "Only one"}</td>
                    <td className="num">{o.price === null ? "Not set" : money(o.price)}</td>
                    <td className="num">{o.tracked ? o.onHand?.toLocaleString("en-GB") ?? "No stock number" : "Not tracked"}</td>
                    <td>{o.sku || "None"}</td>
                    <td>{o.barcodes.join(", ") || "None"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )} />
  </>);
}

export function Products() {
  return (
    <CataloguePage title="Products" sub={(c) => `${c.products.length.toLocaleString("en-GB")} on sale`}>
      {(data, _counted, patch, refresh) => <List data={data} patch={patch} refresh={refresh} />}
    </CataloguePage>
  );
}
