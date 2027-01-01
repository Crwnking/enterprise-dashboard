import { Link } from "react-router-dom";
import { Icon } from "../components/Icon";
import { SECTIONS, TABS } from "../lib/nav";

/** The phone's "More" tab: every page that isn't on the bottom tabs. */
export function More() {
  return (
    <>
      <div className="page-head"><h1>More</h1></div>
      <ul className="list roomy">
        {SECTIONS.filter((s) => !TABS.some((t) => t.path === s.path)).map((s) => (
          <li key={s.path}>
            <Link to={s.path}>
              <span className="line-text"><Icon name={s.icon} /> {s.label}</span>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}

export function NotFound() {
  return (
    <>
      <div className="page-head"><h1>Page not found</h1></div>
      <Link to="/" className="btn">Back to Home</Link>
    </>
  );
}
