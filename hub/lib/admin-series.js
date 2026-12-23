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

export function seriesCandidates() {
  return seriesRows("library_items", "id,title,file_name,series_id", (q) =>
    q.is("deleted_at", null).is("series_id", null),
  );
}

export function seriesMembers(id) {
  if (!uuid.test(id)) return [];
  return seriesRows(
    "library_items",
    "id,title,kind,item_date,is_published,series_order",
    (q) => q.eq("series_id", id).is("deleted_at", null).order("series_order"),
  );
}
