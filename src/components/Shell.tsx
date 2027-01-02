import { useLayoutEffect, useRef } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigationType } from "react-router-dom";
import { useOnline } from "../lib/useOnline";
import { EASE_OUT, moving, pressed } from "../lib/motion";
import { clearLost, useLost } from "../lib/lost";
import { MENU, placeOf, TABS } from "../lib/nav";
import { source } from "../lib/source";
import { Icon } from "./Icon";
import { Logo } from "./Logo";
import { Marker } from "./Marker";
import { Unroll } from "./Unroll";

/**
 * The app frame. Laptop and tablet held sideways: a full-height menu. Phone and tablet held
 * upright: bottom tabs. The switch is pure CSS (styles.css), so turning the
 * tablet swaps layouts instantly.
 */
export function Shell() {
  const online = useOnline();
  const { pathname } = useLocation();
  const back = useNavigationType() === "POP";

  /**
   * Another page starts at its top, with the keyboard inside it. On Back the browser finds the old place by itself.
   * It slides in a short way from the side it is on in the menu, so Back brings the last one in from the other side.
   */
  const main = useRef<HTMLElement>(null), tabs = useRef<HTMLElement>(null), before = useRef(pathname);
  useLayoutEffect(() => {
    if (before.current === pathname) return;
    const place = (path: string) => placeOf(path, tabs.current!.offsetHeight > 0);
    const side = Math.sign(place(pathname) - place(before.current));
    before.current = pathname;
    const page = main.current!;
    page.focus({ preventScroll: true });
    if (!back) document.documentElement.scrollTop = 0;
    if (!side || !moving() || !pressed() || !page.animate) return;
    page.animate({ transform: [`translateX(${side * 28}px)`, "none"], opacity: [0.4, 1] }, { duration: 200, easing: EASE_OUT });
    // Only for as long, so the part still off the edge doesn't give the screen a sideways scroll bar.
    page.parentElement!.animate({ overflowX: ["clip", "clip"] }, { duration: 200 });
  }, [pathname]);

  return (
    <div className="shell">
      <a href="#main" className="sr-only skip">Skip to content</a>
      <nav className="sidebar" aria-label="Main">
        <NavLink to="/" className="brandmark" aria-label="Enterprise Dashboard, home">
          <Logo />
          <span>Enterprise<small>Dashboard</small></span>
        </NavLink>
        <div className="nav-group">
          {MENU.map((s) => (
            <NavLink key={s.path} to={s.path} end={s.path === "/"} className="nav-link"><Icon name={s.icon} />{s.label}</NavLink>
          ))}
        </div>
        <div className="nav-group foot">
          <NavLink to="/settings" className="nav-link"><Icon name="settings" />Settings</NavLink>
        </div>
        <Marker on='.nav-link[aria-current="page"]' />
      </nav>

      <div className="content">
        {source.sample && (
          <div className="banner preview" role="status">
            <Icon name="alert" size={18} />
            <span>Demo with made-up numbers. Nothing you save is sent anywhere, and it goes when you reload the page.</span>
          </div>
        )}
        <Unroll byItself open={!online}>
          <div className="banner offline" role="status">
            <Icon name="wifiOff" size={18} />
            {source.sample ? "Offline. The demo works without the internet." : "Offline. Showing the last copy saved on this device."}
          </div>
        </Unroll>
        <main ref={main} id="main" className="main" tabIndex={-1}>
          <LostCounts />
          <Outlet key={pathname} />
        </main>
      </div>

      <nav ref={tabs} className="tabs" aria-label="Main">
        {TABS.map((t) => (
          <NavLink key={t.path} to={t.path} end={t.path === "/"} className="tab" data-under={(t.path === "/more" && !TABS.some((x) => x.path === pathname)) || undefined}>
            <span className="tab-icon"><Icon name={t.icon} size={22} /></span>
            {t.label}
          </NavLink>
        ))}
        <Marker on='.tab:is([aria-current="page"], [data-under]) .tab-icon' />
      </nav>
    </div>
  );
}

/** Stays until it is closed: a count someone believes was saved is worse than none. */
export function LostCounts() {
  const lost = useLost(), typed = lost.every((l) => l.typed);
  if (!lost.length) return null;
  return (
    <div className="error lost" role="alert">
      <div>
        <p>{typed ? `Typed but not saved. Save count wasn't pressed for:` : lost.length === 1 ? "This count may not have been saved. Count it again:" : "These counts may not have been saved. Count them again:"}</p>
        <ul>{lost.map((l) => <li key={l.id}><Link to={`/stock?${new URLSearchParams({ item: l.id })}`}>{l.name}</Link>, {l.qty.toLocaleString("en-GB")}</li>)}</ul>
      </div>
      <button className="icon-btn plain" aria-label="Close this message" onClick={() => clearLost()}><Icon name="close" size={18} /></button>
    </div>
  );
}
