/** Counts that were typed or sent but not saved, after the person had moved on or the app had closed. Kept on this device, and shown on every page. */
import { useSyncExternalStore } from "react";

/** `typed`: Save count was never pressed. Otherwise it was sent, and may or may not have arrived. */
export interface Lost { id: string; name: string; qty: number; typed: boolean }
type Kept = Lost & { turn: number };
const KEEP = "enterprise-dashboard.counts";
const isLost = (x: unknown): x is Lost => { const l = x as Lost; return !!l && typeof l.id === "string" && typeof l.name === "string" && Number.isInteger(l.qty) && typeof l.typed === "boolean"; };
const key = (l: Lost) => l.id;
const plain = ({ id, name, qty, typed }: Lost): Lost => ({ id, name, qty, typed });
/** `typing` is by box, because an item can be open in two places at once, and in two tabs. */
interface Stored { lost: Lost[]; typing: Record<string, Lost> }
const stored = (): Stored => {
  try {
    const v = JSON.parse(localStorage.getItem(KEEP) ?? "null");
    return { lost: Array.isArray(v?.lost) ? v.lost.filter(isLost).map(plain) : [], typing: Object.fromEntries(Object.entries(v?.typing ?? {}).filter((e): e is [string, Lost] => isLost(e[1])).map(([box, l]) => [box, plain(l)])) };
  } catch { return { lost: [], typing: {} }; }
};
/** Other tabs write here too, so it is read again and only what this one changed is changed. */
const write = (change: (now: Stored) => Stored) => {
  try {
    const { lost: l, typing: t } = change(stored());
    if (l.length || Object.keys(t).length) localStorage.setItem(KEEP, JSON.stringify({ lost: l, typing: t })); else localStorage.removeItem(KEEP);
  } catch { /* storage full or blocked: it is still shown until the app closes */ }
};
/** A number still being typed when a tab or the app closed, however it closed, was never saved, so it joins the lost ones. One in a tab that is still open isn't lost. */
const adopt = (open: Set<string>) => {
  const left = Object.entries(stored().typing).filter(([box]) => !open.has(box.split(" ")[0]!)); if (!left.length) return;
  const found = [...new Map(left.map(([, l]) => [key(l), l])).values()], theirs = new Set(found.map(key));
  write((now) => ({ lost: [...now.lost.filter((l) => !theirs.has(key(l))), ...found], typing: Object.fromEntries(Object.entries(now.typing).filter(([box]) => !left.some(([b]) => b === box))) }));
  show([...lost.filter((l) => !theirs.has(key(l))), ...found.map((l) => ({ ...l, turn: 0 }))]);
};
let lost: Kept[] = stored().lost.map((l) => ({ ...l, turn: 0 })), turns = 0;
const TAB = crypto.randomUUID(), typing = new Map<string, Lost>(), LOCK = "enterprise-dashboard.tab ";
/** The number in a box now, or on its way to the server. Null once there is none. */
export const nowTyping = (box: string, l: Lost | null) => {
  const was = typing.get(box);
  if (l ? was && key(was) === key(l) && was.qty === l.qty && was.typed === l.typed : !was) return;
  if (l) typing.set(box, l); else typing.delete(box);
  write((now) => { const t = { ...now.typing }; if (l) t[`${TAB} ${box}`] = l; else delete t[`${TAB} ${box}`]; return { ...now, typing: t }; });
};
const watching = new Set<() => void>(), done = new Map<string, number>();
const show = (next: Kept[]) => { lost = next; watching.forEach((f) => f()); };
const set = (next: Kept[]) => {
  const mine = new Set([...lost, ...next].map(key));
  write((now) => ({ ...now, lost: [...now.lost.filter((l) => !mine.has(key(l))), ...next.map(plain)] }));
  show(next);
};
// Saved or dismissed in another tab: gone here as well.
if (typeof window !== "undefined") window.addEventListener("storage", (e) => {
  if (e.key !== KEEP && e.key !== null) return;
  const there = new Set(stored().lost.map(key)), next = lost.filter((l) => there.has(key(l)));
  if (next.length < lost.length) show(next);
});

/** Taken as a save starts, so an old one that fails late can't cast doubt on a newer one that worked. */
export const takeTurn = () => ++turns;
/** The newest count of an item replaces an older one, never the other way round: on slow internet an old save can end last. */
export const addLost = (l: Lost, turn = takeTurn()) => {
  const same = (x: Kept) => x.id === l.id;
  if (turn > (done.get(l.id) ?? 0) && !lost.some((x) => same(x) && x.turn > turn)) set([...lost.filter((x) => !same(x)), { ...l, turn }]);
};
/** The item has been counted and saved. Only what was typed before that save started is settled by it. */
export const countSaved = (id: string, turn: number) => { done.set(id, Math.max(turn, done.get(id) ?? 0));
  const later = new Set(lost.filter((x) => x.id === id && x.turn > turn).map(key));
  if (stored().lost.some((x) => x.id === id && !later.has(key(x)))) write((now) => ({ ...now, lost: now.lost.filter((x) => x.id !== id || later.has(key(x))) }));
  if (lost.some((x) => x.id === id && x.turn < turn)) set(lost.filter((x) => x.id !== id || x.turn > turn)); };
export const clearLost = () => set([]);
/** For signing out: also what is still being typed, here or in another tab. */
export const forgetCounts = () => { typing.clear(); show([]); localStorage.removeItem(KEEP); };
export const useLost = () => useSyncExternalStore((f) => { watching.add(f); return () => { watching.delete(f); }; }, () => lost);

// Each open tab holds a lock of its own, which the browser lets go of when the tab closes or crashes.
const locks = typeof navigator === "undefined" ? undefined : navigator.locks;
if (!locks) adopt(new Set([TAB]));
else {
  void locks.request(LOCK + TAB, () => new Promise(() => {}));
  const look = () => locks.query().then(({ held = [] }) => adopt(new Set([TAB, ...held.flatMap((l) => (l.name?.startsWith(LOCK) ? [l.name.slice(LOCK.length)] : []))])), () => {});
  void look(); setTimeout(look, 3000);      // again, as a page that was just refreshed may still be letting go
  document.addEventListener("visibilitychange", () => { if (!document.hidden) void look(); });      // and on coming back, as another tab may have crashed
}
