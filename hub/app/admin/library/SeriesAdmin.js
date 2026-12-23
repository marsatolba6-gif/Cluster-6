import Link from "next/link";
import { notFound } from "next/navigation";
import {
  adminSeries,
  seriesCandidates,
  seriesMembers,
} from "../../../lib/admin-series";
import { seriesHref, suggestSeries } from "../../../lib/series.mjs";
import { manilaDay } from "../../../lib/roster-input.mjs";
import BulkLessons from "./BulkLessons";
import { SaveOrder, SeriesFields, SeriesForm } from "./SeriesForms";

export async function SeriesAdmin({ id, saved, upload, fresh }) {
  if (upload && ["suggest", "new"].includes(id)) notFound();
  if (id === "suggest") {
    const suggestions = suggestSeries(await seriesCandidates());
    return (
      <>
        <Link className="action" href="/admin/library">
          ← Library
        </Link>
        <h1>Suggest series</h1>
        <p>
          Review matches from existing titles and filenames. Each suggestion is
          saved only when you confirm it.
        </p>
        {!suggestions.length && (
          <p className="empty">No matching standalone items.</p>
        )}
        {suggestions.map(({ title, items }) => (
          <details key={title} className="series-admin-panel">
            <summary>
              {title} · {items.length} items
            </summary>
            <ol className="series-order-rows">
              {items.map((item, index) => (
                <li key={item.id}>
                  {item.number ?? index + 1}. {item.title}
                </li>
              ))}
            </ol>
            <SeriesForm>
              <input type="hidden" name="action" value="create" />
              <input
                type="hidden"
                name="items"
                value={items.map(({ id }) => id).join(",")}
              />
              <input type="hidden" name="title" value={title} />
              <input type="hidden" name="published" value="on" />
              <button type="submit">Confirm {title}</button>
            </SeriesForm>
          </details>
        ))}
      </>
    );
  }
  const entry =
    id === "new"
      ? null
      : (await adminSeries()).find((group) => group.id === id);
  if (!entry && id !== "new") notFound();
  const items = entry ? await seriesMembers(entry.id) : [];
  if (upload && entry)
    return (
      <BulkLessons
        series={{
          id: entry.id,
          title: entry.title,
          speaker: entry.speaker,
          published: entry.is_published,
          nextOrder: Math.max(0, ...items.map((i) => i.series_order)) + 1,
        }}
        today={manilaDay()}
        fresh={fresh}
      />
    );
  return (
    <>
      <Link className="action" href="/admin/library">
        ← Library
      </Link>
      <h1>{entry?.title ?? "Add series"}</h1>
      {!entry && <p className="label">Step 1 of 4 · Series details</p>}
      {entry && (
        <Link
          className="action"
          href={"/admin/library/series/" + entry.id + "/lessons"}
        >
          Add lessons →
        </Link>
      )}
      {saved === "1" && <p role="status">Series saved.</p>}
      {entry?.is_published && (
        <Link className="action" href={seriesHref(entry.slug)}>
          View published page →
        </Link>
      )}
      <SeriesForm
        key={entry?.updated_at ?? "new"}
        className="series-admin-panel"
      >
        <input type="hidden" name="action" value={entry ? "edit" : "create"} />
        <input type="hidden" name="id" value={entry?.id ?? ""} />
        <input type="hidden" name="expected" value={entry?.updated_at ?? ""} />
        {!entry && <input type="hidden" name="next" value="lessons" />}
        <SeriesFields entry={entry} />
        <button type="submit">
          {entry ? "Save series" : "Continue to lessons →"}
        </button>
      </SeriesForm>
      {entry && (
        <SaveOrder
          key={items.map((item) => item.id).join(",")}
          id={entry.id}
          items={items}
        />
      )}
    </>
  );
}
