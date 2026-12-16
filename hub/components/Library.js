import Link from "next/link";
import { site } from "../config/site";
import "./library.css";

export default function Library({
  section,
  chapter,
  title,
  count,
  unit,
  children,
}) {
  return (
    <div className="library">
      <div className="hero">
        <div className="label">
          {site.name}　/　Library　/　Chapter {chapter}
        </div>
        <div className="title-line">
          <h1>{title}</h1>
          {count > 0 && (
            <span className="label">
              {count} {unit}
              {count === 1 ? "" : "s"} in library
            </span>
          )}
        </div>
      </div>
      {count ? children : <p className="empty">No records yet</p>}
      <nav aria-label="Library" className="library-index">
        {["Materials", "Lessons", "Photos"].map((name, i) => (
          <Link
            key={name}
            href={"/" + name.toLowerCase()}
            aria-current={section === name.toLowerCase() ? "page" : undefined}
          >
            <span className="label">{["I", "II", "III"][i]}</span> {name}
          </Link>
        ))}
      </nav>
    </div>
  );
}
