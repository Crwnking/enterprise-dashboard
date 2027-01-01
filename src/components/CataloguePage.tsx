import type { ReactNode } from "react";
import { useCatalogue, type Catalogue, type Counted, type Patch } from "../lib/catalogue";
import { ago } from "../lib/format";
import { RefreshButton } from "./RefreshButton";
import { Unroll } from "./Unroll";

/** The frame Stock and Products share: heading, how fresh the numbers are, loading and problems. */
export function CataloguePage({ title, sub, children }: {
  title: string; sub: (c: Catalogue) => string; children: (c: Catalogue, counted: (id: string, kept: Counted) => void, patch: Patch, refresh: () => Promise<boolean>) => ReactNode;
}) {
  const { result, error, refresh, counted, patch } = useCatalogue();
  return (
    <>
      <div className="page-head">
        <div>
          <h1>{title}</h1>
          <p className="sub">{result ? <>{sub(result.data)}{result.source !== "sample" && <>, updated {ago(result.fetchedAt)}</>}</> : error ? "Nothing to show" : "Loading\u2026"}</p>
        </div>
        <RefreshButton label="Refresh" busyLabel={"Refreshing\u2026"} doneLabel="Up to date" onPress={refresh} />
      </div>
      <Unroll byItself open={!!error}>
        <div className="error" role="alert">{error}{result && " This is the last copy saved on this device."}</div>
      </Unroll>
      {result ? children(result.data, counted, patch, refresh)
        : !error && <div className="items" aria-hidden="true">{Array.from({ length: 6 }, (_, i) => <div key={i} className="skeleton" style={{ height: 64, margin: "0.4rem 0" }} />)}</div>}
    </>
  );
}
