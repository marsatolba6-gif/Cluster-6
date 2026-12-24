import { notFound, redirect } from "next/navigation";
import { libraryCategories, libraryRecord } from "../../../lib/admin-library";
import { adminLibraryItems, adminSeries } from "../../../lib/admin-series";
import { demoEnabled } from "../../../lib/demo.mjs";
import PdfSeriesCovers from "./PdfSeriesCovers";
import { firstSeriesPdf } from "../../../lib/series-pdf-cover.mjs";
import { LibraryHome, NewSeriesForm } from "./Folders";
import { LibraryForm } from "./forms";
import { SeriesAdmin } from "./SeriesAdmin";
import "./library.css";

export async function AdminLibrary({ query, segments }) {
  if (demoEnabled())
    return (
      <>
        <h1>Library</h1>
        <p>Library editing is unavailable in demo mode.</p>
      </>
    );
  const [id, edit, sub] = segments;
  if (id === "series") {
    if (segments.length === 3 && sub === "lessons")
      redirect("/admin/library/series/" + edit + "?add=1");
    if (segments.length !== 2) notFound();
    if (edit === "suggest") redirect("/admin/library");
    if (edit === "new")
      return (
        <>
          <h1>New series</h1>
          <NewSeriesForm />
        </>
      );
    return (
      <SeriesAdmin
        id={edit}
        upload={query.add === "1"}
        saved={query.saved === "1"}
      />
    );
  }
  if (id) {
    if (
      !(id === "new" && segments.length === 1) &&
      !(edit === "edit" && segments.length === 2)
    )
      notFound();
    const [item, categories, series] = await Promise.all([
      id === "new" ? null : libraryRecord(id),
      libraryCategories(),
      adminSeries(),
    ]);
    if (id !== "new" && !item) notFound();
    return (
      <>
        <h1>{item ? "Edit item" : "Single item"}</h1>
        <LibraryForm
          item={item}
          initialKind={query.kind === "material" ? "material" : "lesson"}
          categories={categories}
          series={series.map(({ id, title }) => ({ id, title }))}
        />
      </>
    );
  }
  const [items, series] = await Promise.all([
    adminLibraryItems(),
    adminSeries(),
  ]);
  const pending = series.filter((entry) => {
    const first = firstSeriesPdf(
      items.filter((item) => item.series_id === entry.id),
    );
    return first && first.path !== entry.pdf_cover_source;
  });
  return (
    <>
      <PdfSeriesCovers ids={pending.map(({ id }) => id)} />
      <LibraryHome
        items={items}
        series={series.map(({ id, title, is_published }) => ({
          id,
          title,
          is_published,
        }))}
        saved={query.saved === "1" || query.seriesSaved === "1"}
        groupedCategory={
          typeof query.grouped === "string" ? query.grouped.slice(0, 160) : ""
        }
      />
    </>
  );
}
