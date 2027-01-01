import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { barcodeReader, watch, type Reader, type Trouble } from "../lib/camera";
import { plural } from "../lib/format";
import { moving } from "../lib/motion";
import { nameOf } from "../lib/purchasing";
import { withCode, type Pick } from "../lib/scan";
import { Thumb } from "./Browse";

/** `button`: what to press to try again. */
export const troubleWords = (t: Trouble, button: string) => ({
  refused: `The camera isn't allowed. Press the icon beside the address, allow the camera, then press ${button} again.`,
  none: "No camera was found on this device. Type the number instead.",
  busy: `The camera wouldn't start. Close any other app using it, then press ${button} again.`,
  cant: "This device can't read barcodes with its camera. Type the number instead.",
})[t];

const onHide = (f: () => void) => { document.addEventListener("visibilitychange", f); return () => document.removeEventListener("visibilitychange", f); };

/** The camera is on only while this is on screen, and off whenever the page is hidden or the screen locks. */
export function Viewfinder({ reader, onCode, onTrouble }: { reader: Reader; onCode: (c: string) => void; onTrouble: (t: Trouble) => void }) {
  const video = useRef<HTMLVideoElement>(null), say = useRef({ onCode, onTrouble });
  say.current = { onCode, onTrouble };
  const seen = useSyncExternalStore(onHide, () => document.visibilityState !== "hidden");
  const [ready, setReady] = useState(false), [several, setSeveral] = useState(false);
  useEffect(() => {
    if (!seen || !video.current) return;
    setReady(false);
    return watch(video.current, reader, { ready: () => setReady(true), several: setSeveral, code: (c) => say.current.onCode(c), trouble: (t) => say.current.onTrouble(t) });
  }, [seen, reader]);
  return (
    <>
      <div className="viewfinder"><video ref={video} muted playsInline aria-label="What the camera sees" /></div>
      <p className="note" role="status">{!ready ? "Starting the camera\u2026" : several ? "More than one barcode in view. Move closer to one." : "Hold a barcode in front of the camera."}</p>
    </>
  );
}

/** Two or more products with one code: a person chooses. */
export function Choices({ found, onPick }: { found: Pick[]; onPick: (p: Pick) => void }) {
  return (
    <ul className="found">
      {found.map((p) => (
        <li key={p.option.id}><button type="button" onClick={() => onPick(p)}>
          <Thumb src={p.product.image} /><span className="row-main"><span>{nameOf(p.product, p.option)}</span><span className="note">{[p.product.brand, p.option.sku].filter(Boolean).join(", ")}</span></span>
        </button></li>
      ))}
    </ul>
  );
}

/**
 * A button that opens the camera where it stands, on a device that can read barcodes. Each read needs its own press:
 * the camera goes off once it has a code, so a packet still in view can't be taken twice, and it isn't left running
 * while something else is typed. `onPick` does the page's job with the one product and returns what to say.
 */
export function ScanHere({ picks, onPick, missed = "" }: { picks: Map<string, Pick>; onPick: (p: Pick) => string; missed?: string }) {
  const [reader, setReader] = useState<Reader | null>(null);
  const [looking, setLooking] = useState(false), [trouble, setTrouble] = useState<Trouble | null>(null),
    /** what the last read came to; `ask` is a code that more than one product has */ [read, setRead] = useState<{ said: string; ask?: string } | null>(null);
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let gone = false;
    void barcodeReader().then((r) => { if (!gone) setReader(r); });
    return () => { gone = true; };
  }, []);
  // Unlike Scan, the camera doesn't come back with the page: here only a press starts it.
  useEffect(() => { if (looking) return onHide(() => { if (document.visibilityState === "hidden") setLooking(false); }); }, [looking]);
  useEffect(() => {
    if (!looking && !read) return;
    root.current?.scrollIntoView?.({ block: "nearest" });
    // What was pressed has gone, so the keyboard would be nowhere.
    if (document.activeElement === document.body) root.current?.focus({ preventScroll: true });
  }, [looking, read]);

  if (!reader) return null;
  const take = (p: Pick) => setRead({ said: onPick(p) });
  const see = (code: string) => {
    if (moving()) navigator.vibrate?.(15);
    setLooking(false);
    const found = withCode(picks.values(), code);
    if (found.length === 1) take(found[0]!);
    else setRead(found.length ? { said: `${plural(found.length, "product")} have ${code}. Choose the right one.`, ask: code } : { said: `No product has ${code}.${missed}` });
  };
  return (
    <div ref={root} tabIndex={-1} className="scan-here">
      {looking && (
        <>
          <Viewfinder reader={reader} onCode={see} onTrouble={(t) => { setLooking(false); setTrouble(t); }} />
          <button type="button" className="btn" onClick={() => setLooking(false)}>Close camera</button>
        </>
      )}
      <p role="status">{read?.said}</p>
      {read?.ask && <Choices found={withCode(picks.values(), read.ask)} onPick={take} />}
      {trouble && <p className="error" role="alert">{troubleWords(trouble, "Scan a barcode")}</p>}
      {!looking && <button type="button" className="btn scan-open" onClick={() => { setRead(null); setTrouble(null); setLooking(true); }}>{read ? "Scan again" : "Scan a barcode"}</button>}
    </div>
  );
}
