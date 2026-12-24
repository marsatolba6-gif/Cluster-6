import Link from "next/link";
import { notFound } from "next/navigation";
import { adminSeriesRecord, seriesMembers } from "../../../lib/admin-series";
import PdfSeriesCovers from "./PdfSeriesCovers";
import { firstSeriesPdf } from "../../../lib/series-pdf-cover.mjs";
import TidyTitles from "./TidyTitles";
import { FolderDialog, FolderItems, FolderSummary, StatusDot } from "./Folders";
import { DeleteSeriesForm, SeriesFields, SeriesForm } from "./SeriesForms";
import BulkLessons from "./BulkLessons";

export async function SeriesAdmin({ id, upload, saved }) {
  const [entry, items] = await Promise.all([
    adminSeriesRecord(id),
    seriesMembers(id),
  ]);
  if (!entry) notFound();
  const firstPdf = firstSeriesPdf(items);
  const pendingCover = firstPdf && entry.pdf_cover_source !== firstPdf.path;
  const lessons = items.filter((item) => item.kind === "lesson");
  const href = "/admin/library/series/" + id;
  return (
    <>
      <Link className="action" href="/admin/library">
        ‹ Library
      </Link>
      <div className="folder-heading">
        <h1>{entry.title}</h1>
        <FolderDialog
          title="Edit series"
          trigger="✎"
          label="Edit series details"
        >
          <SeriesForm className="series-admin-panel">
            <input type="hidden" name="action" value="edit" />
            <input type="hidden" name="id" value={id} />
            <input type="hidden" name="expected" value={entry.updated_at} />
            <SeriesFields entry={entry} />
            <button type="submit">Save details</button>
          </SeriesForm>
          <details className="series-admin-panel">
            <summary>Delete series…</summary>
            <DeleteSeriesForm entry={entry} />
          </details>
        </FolderDialog>
      </div>
      <p className="folder-meta">
        <StatusDot published={entry.is_published} />{" "}
        <FolderSummary items={items} />
      </p>
      {saved && <p role="status">Saved.</p>}
      <Link className="folder-primary" href={href + "?add=1"}>
        + Add lessons
      </Link>
      {lessons.length > 0 && (
        <TidyTitles
          key={lessons.map((item) => item.content_version).join(",")}
          series={entry}
          lessons={lessons}
        />
      )}
      {pendingCover && !upload && (
        <PdfSeriesCovers ids={[entry.id]} showStatus />
      )}
      <FolderItems
        key={items.map((item) => item.id).join(",")}
        items={items}
        folder={id}
      />
      {upload && (
        <BulkLessons
          series={{
            id,
            title: entry.title,
            speaker: entry.speaker,
            published: entry.is_published,
            nextOrder:
              Math.max(0, ...items.map((item) => item.series_order)) + 1,
          }}
        />
      )}
    </>
  );
}
