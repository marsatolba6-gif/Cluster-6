import Link from "next/link";
import { notFound } from "next/navigation";
import { demoEnabled } from "../../../lib/demo.mjs";
import { contentList, contentRecord } from "../../../lib/admin-content";
import { manilaDay } from "../../../lib/roster-input.mjs";
import { manilaDateTime } from "../../../lib/content-fields.mjs";
import { ContentForm, DeleteContent } from "./forms";
import { goalsEnabled } from "../../../lib/goal-config.mjs";
import "./content.css";

const labels = {
  announcements: ["Announcements", "announcement"],
  events: ["Events", "event"],
  lessons: ["Lessons", "lesson"],
  materials: ["Materials", "material"],
  photos: ["Photos", "photo"],
};

function subtitle(kind, row) {
  switch (kind) {
    case "announcements":
      return [
        row.date,
        !row.is_published
          ? "Draft"
          : Date.parse(row.publish_at) > Date.now()
            ? "Scheduled · " +
              manilaDateTime(row.publish_at).replace("T", " ") +
              " Manila"
            : "Published",
        (row.is_important ?? row.important) && "Important",
      ]
        .filter(Boolean)
        .join(" · ");
    case "events":
      return [row.date, row.start_time?.slice(0, 5), row.location]
        .filter(Boolean)
        .join(" · ");
    case "lessons":
      return [row.lesson_date ?? row.date, row.quarter, row.leader_name]
        .filter(Boolean)
        .join(" · ");
    case "materials":
      return [row.category, row.type].filter(Boolean).join(" · ");
    case "photos":
      return [row.taken_on, row.caption].filter(Boolean).join(" · ");
  }
}

export async function Content({ kind, segments, query }) {
  const [label, single] = labels[kind];
  const demo = demoEnabled();
  const base = "/admin/" + kind;
  if (segments.length) {
    if (demo || segments.length !== 1) notFound();
    const record =
      segments[0] === "new" ? null : await contentRecord(kind, segments[0]);
    if (!record && segments[0] !== "new") notFound();
    return (
      <>
        <Link href={base}>← {label}</Link>
        <h1>
          {record
            ? "Edit " + single
            : kind === "photos"
              ? "Upload photos"
              : "Add " + single}
        </h1>
        <ContentForm
          kind={kind}
          record={record}
          today={manilaDay()}
          attendanceEnabled={goalsEnabled()}
        />
      </>
    );
  }

  const page =
    typeof query.page === "string" && /^\d{1,5}$/.test(query.page)
      ? Math.max(1, Number(query.page))
      : 1;
  const { records, count } = await contentList(kind, page);
  return (
    <>
      <h1>{label}</h1>
      {demo ? (
        <p>Demo content is read-only.</p>
      ) : (
        <Link className="accent" href={base + "/new"}>
          {kind === "photos" ? "Upload photos" : "Add " + single} →
        </Link>
      )}
      {query.saved === "1" && (
        <p className="toast" role="status">
          Saved.
        </p>
      )}
      {records.length === 0 ? (
        <p>{page === 1 ? "No items yet." : "No items on this page."}</p>
      ) : (
        <ul className="content-items">
          {records.map((row, index) => {
            const title = row.title ?? row.event_title ?? "Photo";
            return (
              <li key={row.id ?? index}>
                <div>
                  {demo ? (
                    <strong>{title}</strong>
                  ) : (
                    <Link href={base + "/" + row.id}>{title}</Link>
                  )}
                  <small>{subtitle(kind, row)}</small>
                </div>
                {!demo && (
                  <DeleteContent
                    kind={kind}
                    row={{ id: row.id, content_version: row.content_version }}
                    title={title}
                  />
                )}
              </li>
            );
          })}
        </ul>
      )}
      {!demo && (page > 1 || page * 25 < count) && (
        <div className="content-pages">
          {page > 1 && (
            <Link href={base + "?page=" + (page - 1)}>← Previous</Link>
          )}
          <span>Page {page}</span>
          {page * 25 < count && (
            <Link href={base + "?page=" + (page + 1)}>Next →</Link>
          )}
        </div>
      )}
    </>
  );
}
