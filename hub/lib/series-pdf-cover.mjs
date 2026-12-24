import { libraryPreview } from "./library-config.mjs";
import { seriesItemOrder } from "./series.mjs";

// Use the first PDF viewers may access, including a PDF attached as a preview.
export function firstSeriesPdf(items) {
  for (const item of [...items].sort(seriesItemOrder)) {
    if (item.is_published === false) continue;
    const preview = libraryPreview(item);
    if (preview?.mode === "pdf") return { item, path: preview.path };
  }
  return null;
}
