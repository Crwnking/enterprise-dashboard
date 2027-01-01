import { useEffect, useRef, useState } from "react";
import { Icon } from "./Icon";

/**
 * Says when it is working, and for a moment that it has finished. Its arrows go round once for each press.
 * `onPress` answers whether it worked: if not, the page says why.
 */
export function RefreshButton({ label, busyLabel, doneLabel, onPress }: { label: string; busyLabel: string; doneLabel: string; onPress: () => Promise<boolean> }) {
  const [waiting, setWaiting] = useState(0);
  const [turns, setTurns] = useState(0);
  const [done, setDone] = useState(false);
  const rest = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(rest.current), []);
  const press = async () => {
    setTurns((n) => n + 1);
    setWaiting((n) => n + 1);
    window.clearTimeout(rest.current);
    let worked = false;
    try { worked = await onPress(); } finally { setWaiting((n) => n - 1); setDone(worked); }
    if (worked) rest.current = window.setTimeout(() => setDone(false), 3_000);
  };
  return (
    <>
      <button className="btn small refresh" aria-busy={waiting > 0} onClick={() => void press()}>
        <span className="turn" style={{ rotate: `${turns * 360}deg` }}><Icon name="sync" size={16} /></span>
        {waiting ? busyLabel : done ? doneLabel : label}
      </button>
      <span className="sr-only" role="status">{done && !waiting && doneLabel}</span>
    </>
  );
}
