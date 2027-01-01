import { usePrefs } from "../lib/usePrefs";
import { spread } from "../lib/motion";
import { LOOKS, type Font, type Motion, type TextSize } from "../lib/prefs";
import { Marker } from "../components/Marker";

function Radio<T extends string>({ name, value, current, onPick, className = "opt", children }:
  { name: string; value: T; current: T; onPick: (v: T) => void; className?: string; children: React.ReactNode }) {
  return (
    <label className={className}>
      <input type="radio" className="sr-only" name={name} value={value} checked={current === value} onChange={() => onPick(value)} />
      {children}
    </label>
  );
}

const Glide = () => <Marker on=".opt:has(:checked)" />;

/** How the app looks. Saved in this browser. */
export function Settings() {
  const { prefs, update } = usePrefs();

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Settings</h1>
          <p className="sub">Saved in this browser only.</p>
        </div>
      </div>

      <section className="pref" aria-labelledby="s-look">
        <h2 id="s-look">Colour</h2>
        <div className="looks" role="radiogroup" aria-labelledby="s-look">
          {LOOKS.map((l) => (
            <Radio key={l.id} name="look" value={l.id} current={prefs.look} className="look" onPick={(v) => spread(() => update({ look: v }))}>
              <span className={`mini ${l.id}`} aria-hidden="true" /><span>{l.name}</span>
            </Radio>
          ))}
        </div>
      </section>

      <section className="pref" aria-labelledby="s-text">
        <h2 id="s-text">Text</h2>
        <div className="pref-body">
          <div className="opts" role="radiogroup" aria-label="Text size">
            {([["normal", "Normal"], ["large", "Large"], ["xlarge", "Extra large"]] as [TextSize, string][]).map(([v, l]) => (
              <Radio key={v} name="text" value={v} current={prefs.textSize} onPick={(t) => update({ textSize: t })}>{l}</Radio>
            ))}
            <Glide />
          </div>
          <div className="opts" role="radiogroup" aria-label="Font">
            {([["inter", "Standard", "var(--font-inter)"], ["opendyslexic", "OpenDyslexic", "var(--font-dys)"],
               ["atkinson", "Easy read", "var(--font-atk)"]] as [Font, string, string][]).map(([v, l, f]) => (
              <Radio key={v} name="font" value={v} current={prefs.font} onPick={(t) => update({ font: t })}>
                <span style={{ fontFamily: f }}>{l}</span>
              </Radio>
            ))}
            <Glide />
          </div>
          <label className="switch">
            <input type="checkbox" checked={prefs.bold} onChange={(e) => update({ bold: e.target.checked })} />
            <span>Bold text <span className="muted small">(works with every font)</span></span>
          </label>
        </div>
      </section>

      <section className="pref" aria-labelledby="s-motion">
        <h2 id="s-motion">Animation</h2>
        <div className="pref-body">
          <div className="opts" role="radiogroup" aria-labelledby="s-motion">
            {([["system", "Match this device"], ["on", "On"], ["off", "Off"]] as [Motion, string][]).map(([v, l]) => (
              <Radio key={v} name="motion" value={v} current={prefs.motion} onPick={(t) => update({ motion: t })}>{l}</Radio>
            ))}
            <Glide />
          </div>
          <p className="note">“Match this device” turns animation off if the device is set to reduce motion.</p>
        </div>
      </section>
    </>
  );
}
