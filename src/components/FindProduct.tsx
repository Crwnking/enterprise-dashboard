import { useMemo, useRef, useState, type KeyboardEvent } from "react";
import { plural } from "../lib/format";
import { nameOf } from "../lib/purchasing";
import { looksLikeCode, withCode, type Pick } from "../lib/scan";
import { Thumb } from "./Browse";

const nameIn = (p: Pick) => `${nameOf(p.product, p.option)} ${p.product.brand}`.toLowerCase();
/** Part of a word will do for letters. A number has to be the whole of one, or "pot 1" would be the 12 cm pot by Example Pots. */
function isNamed(p: Pick, words: string[]): boolean {
  const name = nameIn(p), whole = new Set(name.split(/[^\p{L}\p{N}.]+/u));
  return words.every((w) => (/\d/.test(w) ? whole.has(w) : name.includes(w)));
}

const MOST = 8;
/**
 * Type a few letters of the name, the code or the barcode. Arrow keys and Enter work, and a scanner that types ends with Enter.
 * Enter takes the product with exactly that code, the only one a name matches, or the one chosen with the arrows. It never
 * takes the first of several, or a longer code that only contains this one: then the text is selected, so the next scan
 * replaces it. `onMiss` hears a code nobody has. `stay`: keep the keyboard here after a choice.
 */
export function FindProduct({ picks, onPick, onMiss, stay = true, label = "Add a product" }: {
  label?: string; picks: Map<string, Pick>; onPick: (p: Pick) => void; onMiss?: (typed: string) => void; stay?: boolean;
}) {
  const [text, setText] = useState(""), [at, setAt] = useState<number | null>(null), input = useRef<HTMLInputElement>(null);
  const words = text.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const { found, exact } = useMemo(() => {
    if (!words.length) return { found: [], exact: 0 };
    const same = withCode(picks.values(), text);
    if (same.length) return { found: same, exact: same.length };
    return { found: [...picks.values()].filter((p) => words.every((w) => p.hay.includes(w))), exact: 0 };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [picks, text]);
  const code = looksLikeCode(text), named = !exact && found.some((p) => words.every((w) => nameIn(p).includes(w)));
  const sure = exact === 1 || (found.length === 1 && isNamed(found[0]!, words));
  const shown = found.slice(0, MOST), on = Math.min(at ?? (sure ? 0 : -1), shown.length - 1);
  const pick = (p: Pick) => { onPick(p); setText(""); setAt(null); if (stay) input.current?.focus(); else input.current?.blur(); };
  const miss = () => { if (!onMiss) input.current?.select(); else { onMiss(text.trim()); setText(""); } };
  const keys = (e: KeyboardEvent) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); setAt(Math.max(0, Math.min(shown.length - 1, on + (e.key === "ArrowDown" ? 1 : -1)))); }
    if (e.key === "Enter") { e.preventDefault(); if (shown[on]) pick(shown[on]); else if (exact || named) input.current?.select(); else if (words.length) miss(); }
    if (e.key === "Escape") setText("");
  };
  return (
    <div className="find field">
      <label htmlFor="b-find">{label}</label>
      <input id="b-find" ref={input} className="input" role="combobox" aria-expanded={shown.length > 0} aria-controls="b-found" aria-autocomplete="list" aria-activedescendant={shown[on] ? `f-${shown[on].option.id}` : undefined}
             autoComplete="off" enterKeyHint="done" placeholder="Name, code or barcode" value={text} onChange={(e) => { setText(e.target.value); setAt(null); }} onKeyDown={keys} />
      {shown.length > 0 && (
        <ul id="b-found" role="listbox" aria-label="Products found" className="found">
          {shown.map((p, i) => (
            <li key={p.option.id} id={`f-${p.option.id}`} role="option" aria-selected={i === on} onPointerDown={(e) => e.preventDefault()} onClick={() => pick(p)}>
              <Thumb src={p.product.image} /><span className="row-main"><span>{nameOf(p.product, p.option)}</span><span className="note">{[p.product.brand, p.option.sku].filter(Boolean).join(", ")}</span></span>
            </li>
          ))}
        </ul>
      )}
      {words.length > 0 && <p className="note" role="status">{!found.length ? (code ? "No product has this code." : "Nothing matches. Try fewer letters.") : exact > 1 ? `${exact} products have this code. Choose the right one.` : found.length > MOST ? `${found.length.toLocaleString("en-GB")} match. Keep typing to narrow it down.` : code && !exact ? `No product has exactly this code. ${plural(found.length, "product")} below with it in the name or a longer code.` : plural(found.length, "match", "matches")}</p>}
    </div>
  );
}
