import Image from "next/image";
import Link from "next/link";
import { sourceLabels } from "../lib/library-config.mjs";
import { seriesHref } from "../lib/series.mjs";
import PublicLibraryActions from "./PublicLibraryActions";

function typeLabel(item) {
  if (item.source !== "upload") return sourceLabels[item.source] || "Link";
  if (item.mime === "application/pdf") return "PDF";
  if (item.mime?.startsWith("image/")) return "Image";
  if (
    item.mime === "application/msword" ||
    item.mime?.includes("wordprocessingml")
  )
    return "Word";
  if (
    item.mime === "application/vnd.ms-powerpoint" ||
    item.mime?.includes("presentationml")
  )
    return "PowerPoint";
  return "File";
}

function sizeLabel(item, includePages) {
  const parts = [];
  if (includePages && item.pages > 0)
    parts.push(item.pages + (item.pages === 1 ? " page" : " pages"));
  if (item.bytes > 0) {
    const bytes = Number(item.bytes);
    if (bytes < 1024) parts.push(bytes + " B");
    else if (bytes < 1048576) parts.push(Math.round(bytes / 1024) + " KB");
    else parts.push((bytes / 1048576).toFixed(1) + " MB");
  }
  return parts.join(" · ");
}

export default function LibraryRow({ item, group, position }) {
  const type = typeLabel(item);
  const details = sizeLabel(item, !position);
  return (
    <li className="public-library-row" id={item.kind + "-" + item.id}>
      <span className="library-file-tile" aria-hidden="true">
        {position ? (
          <span className="label">#{position}</span>
        ) : item.thumbnail ? (
          <Image
            src={item.thumbnail}
            alt=""
            width={58}
            height={58}
            unoptimized
          />
        ) : (
          type
        )}
      </span>
      <div className="library-row-text">
        <h2>{item.title}</h2>
        <div className="library-row-meta">
          {!position && (
            <>
              <span className="library-chip">
                {item.kind === "lesson" ? "Lesson" : "Material"}
              </span>
              {item.category && (
                <span className="library-chip">{item.category}</span>
              )}
              {group && (
                <Link className="library-chip" href={seriesHref(group.slug)}>
                  {group.title}
                </Link>
              )}
              {item.pinned && <span>Pinned</span>}
              {item.kind === "lesson" && item.speaker && (
                <span>{item.speaker}</span>
              )}
            </>
          )}
          <span>{type}</span>
          {details && <span>{details}</span>}
        </div>
        {!position && item.description && <p>{item.description}</p>}
      </div>
      <PublicLibraryActions {...item} />
    </li>
  );
}
