/** The delivery being typed in, kept in this browser so a closed tab doesn't lose it. */
import type { Draft } from "./purchasing";

const KEY = "enterprise-dashboard.delivery";

export function savedDraft(): Draft | null {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "null") as Draft | null;
    return v && Array.isArray(v.lines) ? v : null;
  } catch { return null; }
}

/** null puts it away. */
export function saveDraft(draft: Draft | null) {
  try {
    if (draft) localStorage.setItem(KEY, JSON.stringify(draft)); else localStorage.removeItem(KEY);
  } catch { /* storage full or blocked: it is still on the screen */ }
}
