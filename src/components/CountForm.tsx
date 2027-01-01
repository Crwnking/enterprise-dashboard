import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import type { Counted, Option } from "../lib/catalogue";
import { LoadError } from "../lib/load";
import { addLost, countSaved, nowTyping, takeTurn } from "../lib/lost";
import { moving } from "../lib/motion";
import { source } from "../lib/source";
import { useCanSave } from "../lib/useOnline";
import { Icon } from "./Icon";
import { Unroll } from "./Unroll";

/** What was kept, in full, because it can differ from the number typed. */
function savedWords(qty: number, k: Counted, was: number | null): string {
  const parts = [k.setAside > 0 && `${k.setAside} set aside for online orders`, k.elsewhere > 0 && `${k.elsewhere} more kept somewhere else`].filter(Boolean);
  return parts.length
    ? `Saved: ${qty} counted, ${parts.join(", ")}, so ${k.onHand} to sell.`
    : `Saved: ${k.onHand}${was === null ? "" : `, was ${was}`}.`;
}

/** `settling`: the mismatch card says what to do next itself. Anywhere else, say plainly that the website didn't change. */
export function CountForm({ option, name, location, settling = false, onSaved }: {
  option: Option; name: string; location: string | null; settling?: boolean; onSaved: (kept: Counted) => void;
}) {
  const box = useId();
  const online = useCanSave();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<{ ok: boolean; text: string } | null>(null);
  const attempt = useRef<{ qty: number; key: string } | null>(null);
  const words = useRef<HTMLParagraphElement>(null), gone = useRef(false);
  /** What would be lost by leaving now: a count typed, and not on its way. */
  const left = useRef<Parameters<typeof addLost>[0] | null>(null);
  useEffect(() => { gone.current = false; return () => { gone.current = true; if (left.current) { addLost(left.current); nowTyping(box, null); } }; }, []);
  /** On a phone what it says after saving opens under the tabs at the bottom. */
  const showWords = () => { words.current?.scrollIntoView?.({ block: "nearest", behavior: moving() ? "smooth" : "instant" }); };
  useEffect(showWords, [said]);
  const typed = text.trim();
  const qty = /^\d{1,5}$/.test(typed) ? Number(typed) : null;
  useEffect(() => { left.current = qty === null || (busy && attempt.current?.qty === qty) ? null : { id: option.id, name, qty, typed: !said || said.ok };
    // Kept as it is typed, because an app that is closed or stops has no moment to do it.
    if (!gone.current) nowTyping(box, left.current ?? (busy && attempt.current ? { id: option.id, name, qty: attempt.current.qty, typed: false } : null));
  });
  /**
   * Minus and plus go on from what's typed, or from 0 like a tally. Never from the number here now: that leaves out
   * items put aside for orders, and a count includes them. Something typed that isn't a count is left alone.
   */
  const base = typed ? qty : 0;
  const saved = !!said?.ok && !typed && !busy;
  /** What it said was about the last number, so it goes once there is another. */
  const change = (to: string) => { setText(to); setSaid(null); };

  async function save(e: FormEvent) {
    e.preventDefault();
    if (qty === null || busy) return;
    setBusy(true);
    const turn = takeTurn();
    try {
      if (attempt.current?.qty !== qty) attempt.current = { qty, key: crypto.randomUUID() };
      const kept = await source.saveCount(option.id, location, qty, attempt.current.key);
      attempt.current = null;
      countSaved(option.id, turn);
      setSaid({ ok: true, text: savedWords(qty, kept, option.onHand)
        + (settling ? "" : kept.sent ? source.sample ? " One stock count is on, so with real data the website would change by itself. In the demo nothing is sent." : " The website changes by itself in a few minutes. Don't type it in there too."
          : ` This doesn't change the website. If it's sold online, set its stock there to ${kept.onHand - kept.elsewhere} too.`) });
      setText((now) => (now.trim() === typed ? "" : now)); // unless it was changed while this one was saving
      onSaved(kept);
      if (moving()) navigator.vibrate?.(15);
    } catch (err) {
      // They have moved on, as after scanning the next one, so there is nowhere here to say it.
      if (gone.current) return addLost({ id: option.id, name, qty, typed: false }, turn);
      setSaid({ ok: false, text: err instanceof LoadError && err.reached ? "The count wasn't saved. The server had a problem." : "The count may not have been saved. Check the internet connection and press Save count again. It won't count twice." });
    } finally { setBusy(false); if (gone.current) nowTyping(box, null); }
  }

  return (
    <form className="count" onSubmit={(e) => void save(e)}>
      <label htmlFor={box}>Counted it? Type how many there are, or press plus for each one. Include any put aside for orders.</label>
      <div className="count-row">
        <div className="stepper">
          <button type="button" aria-label="One fewer" disabled={!base} onClick={() => change(String(base! - 1))}><Icon name="minus" /></button>
          <input id={box} inputMode="numeric" enterKeyHint="done" autoComplete="off" value={text} onChange={(e) => change(e.target.value)} />
          <button type="button" aria-label="One more" disabled={base === null || base >= 99_999} onClick={() => change(String(base! + 1))}><Icon name="plus" /></button>
        </div>
        <button className={`btn primary${saved ? " saved" : ""}`} disabled={qty === null || busy || !online}>
          {busy ? "Saving\u2026" : saved ? <><span className="tick"><Icon name="tick" size={18} /></span>Saved</> : "Save count"}
        </button>
      </div>
      {typed && qty === null && <p className="note">{/^\d+$/.test(typed) ? "That's too many. The most it takes is 99,999." : "Use a whole number, like 12."}</p>}
      {!online && <p className="note">Counts can be saved once you're back online.</p>}
      <Unroll open={!!said} onOpened={showWords}>{said && <p ref={words} className={said.ok ? "success" : "error"} role={said.ok ? "status" : "alert"}>{said.text}</p>}</Unroll>
    </form>
  );
}
