/** What the Sync page shows: are the website and the till connected, and what did the import have trouble with. */
import type { SyncHealth } from "./home";

export type IssueKind = "order_failed" | "product_failed" | "bad_barcode" | "duplicate_sku" | "negative_stock";
export interface Issue { id: number; channel: "website" | "till"; kind: IssueKind; external_id: string; detail: string }
/** One barcode found on two items. The till can only ring up the first. */
export interface BarcodeClash { id: number; value: string; item: string; other: string }
export interface Waiting { id: string; summary: string; affected_count: number; created_at: string }
/** Stock changes on their way to the website: how many items, and the ones that have waited longest. */
export interface StockSharing { enabled: boolean; count: number; first: { item: string; change: number; /** nothing goes until both numbers have been compared */ checking?: boolean; error: string | null }[] }
export interface SyncInfo {
  sync: SyncHealth[];
  polled: { channel: string; resource: string; last_polled_at: string | null }[];
  issues: Issue[];
  barcodes: BarcodeClash[];
  waiting: Waiting[];
  /** null: the source can't send stock to the website */
  sharing: StockSharing | null;
}

/** The website and the till can use the same number for different items, so which one it is is part of the key. */
export const issueKey = (i: Pick<Issue, "channel" | "external_id">) => `${i.channel}:${i.external_id}`;
