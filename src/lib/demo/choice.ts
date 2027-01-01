/** Which made-up data to show. Add ?data=worst, ?data=one or ?data=empty to the address to see how the pages cope. */
import type { Catalogue } from "../catalogue";
import type { HomeSummary } from "../home";
import type { SyncInfo } from "../sync";
import { EMPTY, ONE, WORST } from "./awkward";
import { sampleCatalogue } from "./catalogue";
import { sampleHome } from "./home";
import { sampleSync } from "./sync";

export interface Pretend { home: (day: string) => HomeSummary; catalogue: () => Catalogue; sync: () => SyncInfo }

/** The address the app was opened with: links inside the app drop what's after the "?". */
const FIRST = typeof location === "undefined" ? "" : location.search;
const choices = (): Record<string, Pretend> => ({ worst: WORST, one: ONE, empty: EMPTY });

/** "worst", "one", "empty", or "" for the plain demo. */
export function pretending(): string {
  const asked = new URLSearchParams(FIRST).get("data") ?? "";
  return Object.hasOwn(choices(), asked) ? asked : "";
}

export const pretend = (): Pretend => choices()[pretending()] ?? { home: sampleHome, catalogue: sampleCatalogue, sync: sampleSync };
