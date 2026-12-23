export const normalizeLibraryText = (value) =>
  String(value ?? "")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase();

export const seriesHref = (slug) =>
  "/library/series/" + encodeURIComponent(slug);

export function seriesSlug(title) {
  return (
    normalizeLibraryText(title)
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 110)
      .replace(/-$/, "") || "series"
  );
}

export function seriesStats(items) {
  const dates = items
    .map((item) => item.itemDate)
    .filter(Boolean)
    .sort();
  const lessons = items.filter((item) => item.kind === "lesson").length;
  const materials = items.length - lessons;
  const count = [
    lessons > 0 && lessons + (lessons === 1 ? " lesson" : " lessons"),
    materials > 0 && materials + (materials === 1 ? " material" : " materials"),
  ]
    .filter(Boolean)
    .join(" · ");
  return { count, first: dates[0], last: dates.at(-1) };
}

export const seriesItemOrder = (a, b) =>
  (a.seriesOrder ?? a.series_order) - (b.seriesOrder ?? b.series_order) ||
  a.id.localeCompare(b.id);

export function suggestSeries(items) {
  const groups = new Map();
  for (const item of items) {
    if (item.series_id) continue;
    const names = [item.title, item.file_name]
      .filter(Boolean)
      .map((text) =>
        text.replace(/\.[a-z0-9]{2,5}$/i, "").replaceAll("_", " "),
      );
    const numbered = names
      .map((text) =>
        text.match(
          /^(.{2,100}?)\s*[\s-]+(?:lesson\s+)?(\d{1,3})(?=$|[\s.:-])/i,
        ),
      )
      .find(Boolean);
    const prefix =
      numbered ||
      names
        .map((text) => text.match(/^(.{2,100}?)(?:\s+[-–—]\s+|:\s+)\S/))
        .find(Boolean);
    if (!prefix) continue;
    const title = prefix[1].trim().replace(/[\s-]+$/, "");
    if (!/\p{L}/u.test(title)) continue;
    const key = normalizeLibraryText(title);
    if (!groups.has(key)) groups.set(key, { title, items: [] });
    groups.get(key).items.push({
      id: item.id,
      title: item.title,
      number: numbered ? Number(numbered[2]) : null,
    });
  }
  return [...groups.values()]
    .filter(({ items }) => items.length > 1)
    .map(({ title, items }) => ({
      title,
      items: items.sort(
        (a, b) =>
          (a.number ?? Infinity) - (b.number ?? Infinity) ||
          a.title.localeCompare(b.title),
      ),
    }));
}
