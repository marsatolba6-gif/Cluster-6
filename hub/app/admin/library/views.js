import Link from "next/link";
import { notFound } from "next/navigation";
import { date } from "../../../components/ui";
import {
  libraryCategories,
  libraryList,
  libraryRecord,
} from "../../../lib/admin-library";
import { libraryLink, sourceLabels } from "../../../lib/library-config.mjs";
import { demoEnabled } from "../../../lib/demo.mjs";
import { manilaDay } from "../../../lib/roster-input.mjs";
import { LibraryActions, LibraryForm } from "./forms";
import "./library.css";

const kindOf = (value) => (["lesson", "material"].includes(value) ? value : "");
const filterText = (value, limit) =>
  typeof value === "string" ? value.trim().slice(0, limit) : "";

function pageLink(filters, page) {
  return (
    "/admin/library?" + new URLSearchParams({ ...filters, page: String(page) })
  );
}

export async function AdminLibrary({ query, segments }) {
  if (demoEnabled())
    return (
      <>
        <h1>Library</h1>
        <p className="empty">Library editing is unavailable in demo mode.</p>
      </>
    );
  const [id, edit] = segments;
  const kind = kindOf(query.kind);
  if (id) {
    if (
      !(id === "new" && segments.length === 1) &&
      !(edit === "edit" && segments.length === 2)
    )
      notFound();
    const item = id === "new" ? null : await libraryRecord(id);
    if (id !== "new" && !item) notFound();
    const categories = await libraryCategories();
    return (
      <>
        <div className="label">Cluster 6 / Library</div>
        <h1>{item ? "Edit item" : "Add to the Library"}</h1>
        <LibraryForm
          item={item}
          initialKind={kind || "lesson"}
          categories={categories}
          today={manilaDay()}
        />
      </>
    );
  }
  const page = /^\d{1,5}$/.test(query.page)
    ? Math.max(1, Number(query.page))
    : 1;
  const search = filterText(query.search, 120);
  const category = filterText(query.category, 100);
  const filters = { kind, search, category };
  const [{ records, count }, categories] = await Promise.all([
    libraryList({ ...filters, page }),
    libraryCategories(),
  ]);
  return (
    <>
      <div className="label">Cluster 6 / Content</div>
      <h1>Library</h1>
      {query.saved === "1" && <p role="status">Library item saved.</p>}
      <form className="library-admin-filters" action="/admin/library">
        <label>
          Search titles
          <input
            name="search"
            type="search"
            defaultValue={search}
            maxLength={120}
          />
        </label>
        <label>
          Kind
          <select name="kind" defaultValue={kind}>
            <option value="">All kinds</option>
            <option value="lesson">Lessons</option>
            <option value="material">Materials</option>
          </select>
        </label>
        <label>
          Category
          <select name="category" defaultValue={category}>
            <option value="">All categories</option>
            {categories.map((name) => (
              <option key={name}>{name}</option>
            ))}
          </select>
        </label>
        <button type="submit">Apply filters</button>
        <Link href={"/admin/library/new" + (kind ? "?kind=" + kind : "")}>
          Add item →
        </Link>
      </form>
      {records.length ? (
        <ul className="library-admin-list">
          {records.map((item) => (
            <li key={item.id}>
              <h2>{item.title}</h2>
              <p className="library-admin-labels">
                <span>{item.kind === "lesson" ? "Lesson" : "Material"}</span>
                <span>{item.category || "Uncategorized"}</span>
                <time dateTime={item.item_date}>{date(item.item_date)}</time>
                <span>{sourceLabels[item.source_type]}</span>
                <span>{item.is_published ? "Published" : "Draft"}</span>
                {item.is_pinned && <span>Pinned</span>}
              </p>
              <LibraryActions
                item={{
                  id: item.id,
                  title: item.title,
                  content_version: item.content_version,
                  is_published: item.is_published,
                  is_pinned: item.is_pinned,
                  source_type: item.source_type,
                }}
                preview={Boolean(
                  item.preview_path ||
                  item.mime_type === "application/pdf" ||
                  /\.pdf$/i.test(item.storage_path || "") ||
                  libraryLink(item.source_url)?.frame,
                )}
              />
            </li>
          ))}
        </ul>
      ) : (
        <p className="empty">No items match these filters.</p>
      )}
      {(page > 1 || count > page * 20) && (
        <nav className="library-row-actions" aria-label="Library pages">
          {page > 1 && (
            <Link href={pageLink(filters, page - 1)}>← Previous</Link>
          )}
          <span>Page {page}</span>
          {count > page * 20 && (
            <Link href={pageLink(filters, page + 1)}>Next →</Link>
          )}
        </nav>
      )}
    </>
  );
}
