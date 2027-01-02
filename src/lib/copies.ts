/**
 * The last answer to each page, kept in this browser so the app still opens without the internet. The demo needs none:
 * its numbers are made on the device. If your data source has people signing in, call clearCopies() when one
 * signs out, then reload the page: the product list is also held in memory until then.
 */
import { saveDraft } from "./draft";
import { LoadError } from "./load";
import { forgetCounts } from "./lost";
import { source } from "./source";

export interface Result<T> {
  data: T;
  /** "live" from the source, "cached" = the last copy on this device, "sample" = made up */
  source: "live" | "cached" | "sample";
  fetchedAt: string;
}

const KEY = "enterprise-dashboard.copy.";

function keep(page: string, key: string, result: unknown) {
  // A full or blocked store only costs the offline copy, never the live screen.
  try { localStorage.setItem(KEY + page, JSON.stringify({ key, result })); } catch { /* no offline copy */ }
}

/** The copy for exactly these dates or this choice, so offline never shows one month as another. */
function kept<T>(page: string, key: string): Result<T> | null {
  try {
    const v = JSON.parse(localStorage.getItem(KEY + page) ?? "null") as { key: string; result: Result<T> } | null;
    return v?.key === key ? v.result : null;
  } catch { return null; }
}

/** Reads from the source. Only when it can't be reached is the copy from last time used. `page` null = keep no copy. */
export async function readWithCopy<T>(page: string | null, key: string, read: () => Promise<T>): Promise<Result<T>> {
  try {
    const result: Result<T> = { data: await read(), source: source.sample ? "sample" : "live", fetchedAt: new Date().toISOString() };
    if (page && !source.sample) keep(page, key, result);
    return result;
  } catch (e) {
    const had = page && !(e instanceof LoadError && e.reached) ? kept<T>(page, key) : null;
    if (had) return { ...had, source: "cached" };
    throw e;
  }
}

/** Everything of one person's: the copies, a half-typed delivery and unsaved counts. How the app looks stays. */
export function clearCopies() {
  saveDraft(null);
  forgetCounts();
  for (const k of Object.keys(localStorage)) if (k.startsWith(KEY)) localStorage.removeItem(k);
}
