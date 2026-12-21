import Link from "next/link";
import { site } from "../config/site";
import { identity } from "../lib/admin";
import { demoEnabled } from "../lib/demo.mjs";
import "./library.css";

export default async function Library({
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
          {site.name}　/　Photos　/　Chapter {chapter}
        </div>
        <div className="title-line">
          <h1>{title}</h1>
          {count > 0 && (
            <span className="label">
              {count} {unit}
              {count === 1 ? "" : "s"}
            </span>
          )}
        </div>
      </div>
      {count ? (
        children
      ) : (
        <div className="library-empty photo-library-empty">
          <span className="photo-empty-number" aria-hidden="true">
            00
          </span>
          <p className="empty">
            Photos from Cluster 6 gatherings will appear here.
          </p>
          {canAdd && (
            <Link href="/admin/photos/new" className="action" prefetch={false}>
              Add first record →
            </Link>
          )}
        </div>
      )}
    </div>
  );
}
