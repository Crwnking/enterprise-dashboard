/** Shared by every page that reads from the data source. */

/**
 * What a data source throws when something goes wrong. `reached`: the other end answered with a problem, so the internet
 * connection isn't to blame. Anything else that is thrown counts as "couldn't be reached".
 *
 * `code` is for the answers a page deals with in its own way:
 * - "changed": somebody else changed it first, so nothing was saved
 * - "not_allowed": this person may not change it
 * - "saved_before": an earlier try of the same delivery was saved, with other lines
 * - "counted_that_day": something on the delivery was counted the day it came; `detail` is a JSON list of option ids
 * - "other_price": another price is already approved for the product
 */
export class LoadError extends Error {
  constructor(message: string, readonly reached: boolean, readonly code?: string, readonly detail?: string) { super(message); }
}

/** What to tell the person when a page can't load. */
export function loadProblem(e: unknown, what: string): string {
  return e instanceof LoadError && e.reached
    ? `Couldn't load ${what}. The server had a problem. Try again in a minute.`
    : `Couldn't load ${what}. Check the internet connection and try again.`;
}
