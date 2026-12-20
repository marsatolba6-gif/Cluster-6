import Link from "next/link";
import { site } from "../config/site";
import { identity } from "../lib/admin";
import { libraryEnabled } from "../lib/library-config.mjs";
import { demoEnabled } from "../lib/demo.mjs";
import "./library.css";

const emptyCopy = {
  materials: "Guides and templates for your group will appear here.",
  lessons: "Weekly teaching notes and lesson links will appear here.",
  photos: "Photos from Cluster 6 gatherings will appear here.",
};

export default async function Library({
  section,
  chapter,
  title,
  count,
  unit,
  children,
}) {
  const canAdd =
    !count && !demoEnabled() && (await identity())?.role === "Admin";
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
      <nav aria-label="Library sections" className="library-index">
        {["Materials", "Lessons", "Photos"].map((name, i) => (
          <Link
            key={name}
            href={i === 0 ? "/library" : "/library?tab=" + name.toLowerCase()}
            aria-current={section === name.toLowerCase() ? "page" : undefined}
          >
            <span className="label">{["I", "II", "III"][i]}</span> {name}
          </Link>
        ))}
      </nav>
      {count ? (
        children
      ) : (
        <div className="library-empty">
          <p className="empty">{emptyCopy[section]}</p>
          {canAdd && (
            <Link
              href={
                libraryEnabled() && section !== "photos"
                  ? "/admin/library/new?kind=" +
                    (section === "lessons" ? "lesson" : "material")
                  : "/admin/" + section + "/new"
              }
              className="action"
              prefetch={false}
            >
              Add first record →
            </Link>
          )}
        </div>
      )}
    </div>
  );
}
