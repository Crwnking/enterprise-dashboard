/** The delivery being typed in, kept in this browser so a closed tab doesn't lose it. */
import type { Draft, DraftLine } from "./purchasing";

const KEY = "enterprise-dashboard.delivery";

const texts = (v: unknown, names: string[]) => !!v && typeof v === "object" && names.every((n) => typeof (v as Record<string, unknown>)[n] === "string");
/** Whole, and not from an older version or damaged: a half-read one would stop the page from opening at all. */
const isDraft = (v: unknown): v is Draft => texts(v, ["id", "supplier", "day", "reference"]) && !!(v as Draft).counted && typeof (v as Draft).counted === "object" && Array.isArray((v as Draft).lines)
  && (v as Draft).lines.every((l: DraftLine) => texts(l, ["key", "option", "packs", "size", "price"]) && (l.vat === null || typeof l.vat === "number"));

export function savedDraft(): Draft | null {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(KEY) ?? "null");
    return isDraft(v) ? v : null;
  } catch { return null; }
}

/** null puts it away. */
export function saveDraft(draft: Draft | null) {
  try {
    if (draft) localStorage.setItem(KEY, JSON.stringify(draft)); else localStorage.removeItem(KEY);
  } catch { /* storage full or blocked: it is still on the screen */ }
}
