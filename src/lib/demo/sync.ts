/** Made-up connections, and a few problems of each kind for the Sync page to show. */
import { issueKey, type Issue, type IssueKind, type SyncInfo } from "../sync";
import { madeUpBarcode } from "./catalogue";
import { pretend } from "./choice";

export function sampleSync(): SyncInfo {
  const at = (mins: number) => new Date(Date.now() - mins * 60_000).toISOString();
  const issue = (id: number, kind: IssueKind, detail: string): Issue => ({ id, channel: "website", kind, external_id: `demo-${id}`, detail });
  return {
    sync: ([["website", 3], ["till", 1]] as const).map(([channel, mins]) => (
      { channel, last_success_at: at(mins), last_failure_at: null, last_error: null, consecutive_failures: 0 })),
    polled: [{ channel: "website", resource: "orders", last_polled_at: at(3) }, { channel: "website", resource: "products", last_polled_at: at(3) }],
    issues: [issue(1, "bad_barcode", 'Barcode "2.0E+12" is not a usable barcode'), issue(2, "bad_barcode", 'Barcode "blue one" is not a usable barcode'),
             issue(3, "negative_stock", "The channel said -4 in stock, so it starts at 0"), issue(4, "product_failed", "The product came without a name")],
    barcodes: [{ id: 1, value: madeUpBarcode(1170), item: "Recycled glass tumbler", other: "Water jug, 1 litre" }],
    sharing: { enabled: false, count: 0, first: [] },
    waiting: [{ id: "w1", summary: "Put up 4 prices by 3%", affected_count: 4, created_at: at(140) }],
  };
}

const NAMES: Record<string, string> = { "website:demo-1": "Nest box", "website:demo-2": "Brass coat hook", "website:demo-3": "Foam kneeler" };
/** Orders and products that didn't come in have no product to name, so they are left out. */
export const issueNames = (issues: Issue[]) => new Map(issues.map(issueKey).flatMap((k): [string, string][] => (NAMES[k] ? [[k, NAMES[k]]] : [])));

// what was changed while the demo is open
const closed = new Set<number>();
let sharing: boolean | null = null;
export function syncNow(): SyncInfo {
  const now = pretend().sync();
  return { ...now, issues: now.issues.filter((i) => !closed.has(i.id)), sharing: now.sharing && { ...now.sharing, enabled: sharing ?? now.sharing.enabled } };
}
export const closeIssue = (id: number) => { closed.add(id); };
export const setStockSharing = (on: boolean) => { sharing = on; };
