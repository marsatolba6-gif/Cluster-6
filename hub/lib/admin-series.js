import "server-only";
import { viewerDatabase } from "./content";
import { uuid } from "./library-config.mjs";

async function seriesRows(table, select, setup) {
  const db = viewerDatabase();
  const records = [];
  for (let start = 0; ; start += 500) {
    const { data, error } = await setup(db.from(table).select(select))
      .order("id")
      .range(start, start + 499);
    if (error) throw Error("Series records are unavailable.");
    records.push(...data);
    if (data.length < 500) return records;
  }
}

export function adminSeries() {
  return seriesRows("series", "*", (q) => q.order("sort_order").order("title"));
}

const itemFields =
  "id,title,kind,category,item_date,is_published,is_pinned,series_id,series_order,source_type,source_url,storage_path,preview_path,mime_type,content_version";
export function adminLibraryItems() {
  return seriesRows("library_items", itemFields, (q) =>
    q
      .is("deleted_at", null)
      .order("is_pinned", { ascending: false })
      .order("item_date", { ascending: false }),
  );
}

export function seriesMembers(id) {
  if (!uuid.test(id)) return [];
  return seriesRows("library_items", itemFields, (q) =>
    q.eq("series_id", id).is("deleted_at", null).order("series_order"),
  );
}

export function adminSeriesRecord(id) {
  if (!uuid.test(id)) return null;
  return seriesRows("series", "*", (q) => q.eq("id", id)).then(
    ([entry]) => entry,
  );
}
