"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { date } from "../../../components/ui";
import { libraryPreview } from "../../../lib/library-config.mjs";
import { normalizeLibraryText, seriesStats } from "../../../lib/series.mjs";
import { LibraryActions } from "./forms";
import { SeriesForm } from "./SeriesForms";
import { saveSeries } from "./series-action";

const folderHref = (id) => "/admin/library/series/" + id;

export function FolderDialog({ trigger, label, title, children }) {
  const dialog = useRef(null);
  const id = useId();
  return (
    <>
      <button
        type="button"
        aria-label={label}
        onClick={() => dialog.current.showModal()}
      >
        {trigger}
      </button>
      <dialog className="folder-dialog" ref={dialog} aria-labelledby={id}>
        <div className="folder-dialog-head">
          <h2 id={id}>{title}</h2>
          <button
            type="button"
            aria-label="Close"
            onClick={() => dialog.current.close()}
          >
            ×
          </button>
        </div>
        {children}
      </dialog>
    </>
  );
}

export function NewSeriesForm() {
  return (
    <SeriesForm className="series-admin-panel">
      <input type="hidden" name="action" value="create" />
      <label>
        Series title
        <input name="title" maxLength={160} required autoFocus />
      </label>
      <button type="submit">Create series →</button>
    </SeriesForm>
  );
}

export function StatusDot({ published }) {
  return (
    <span
      className="folder-dot"
      data-published={published}
      title={published ? "Published" : "Draft"}
    >
      <span className="sr-only">{published ? "Published" : "Draft"}</span>
    </span>
  );
}

export function FolderSummary({ items }) {
  const { count, first, last } = seriesStats(
    items.map(({ kind, item_date }) => ({ kind, itemDate: item_date })),
  );
  const range =
    first && (first === last ? date(first) : date(first) + " – " + date(last));
  return (
    <span>
      {count || "0 lessons"}
      {range && " · " + range}
    </span>
  );
}

function GroupBanner({ items, series, groupedCategory }) {
  const [dismissed, setDismissed] = useState([]);
  useEffect(() => {
    try {
      const stored = JSON.parse(
        localStorage.getItem("hub-library-group-dismissed") || "[]",
      );
      const previous = Array.isArray(stored) ? stored : [];
      const next = groupedCategory
        ? [...new Set([...previous, groupedCategory])]
        : previous;
      setDismissed(next);
      if (groupedCategory)
        localStorage.setItem(
          "hub-library-group-dismissed",
          JSON.stringify(next),
        );
    } catch {
      setDismissed(groupedCategory ? [groupedCategory] : []);
    }
  }, [groupedCategory]);
  const candidates = new Map();
  for (const item of items) {
    const name = item.category;
    if (!name || item.series_id || dismissed.includes(name)) continue;
    const folder = series.find((entry) => entry.title === name);
    if (!folder && !/\sseries\s*$/i.test(name)) continue;
    if (!candidates.has(name)) candidates.set(name, { folder, ids: [] });
    candidates.get(name).ids.push(item.id);
  }
  const suggestion = [...candidates].find(
    ([, group]) => group.ids.length <= 500,
  );
  if (!suggestion) return null;
  const [name, group] = suggestion;
  function dismiss() {
    const next = [...dismissed, name];
    setDismissed(next);
    try {
      localStorage.setItem("hub-library-group-dismissed", JSON.stringify(next));
    } catch {}
  }
  return (
    <aside className="folder-banner">
      <SeriesForm>
        <input type="hidden" name="action" value="group" />
        <input type="hidden" name="category" value={name} />
        <input type="hidden" name="id" value={group.folder?.id || ""} />
        <input type="hidden" name="items" value={group.ids.join(",")} />
        <p>
          Group ‘{name}’ ({group.ids.length}{" "}
          {group.ids.length === 1 ? "item" : "items"}) into a series?
        </p>
        {group.folder?.is_published === false && (
          <p className="fine">
            This is a draft series. Grouped items will be hidden from viewers.
          </p>
        )}
        <button type="submit">Group</button>
        <button type="button" onClick={dismiss}>
          Not now
        </button>
      </SeriesForm>
    </aside>
  );
}

export function LibraryHome({ items, series, saved, groupedCategory }) {
  const [search, setSearch] = useState("");
  const [limit, setLimit] = useState(20);
  const [folderLimit, setFolderLimit] = useState(20);
  const term = normalizeLibraryText(search.trim());
  const matches = (title) => normalizeLibraryText(title).includes(term);
  const grouped = new Map();
  for (const item of items) {
    if (!item.series_id) continue;
    if (!grouped.has(item.series_id)) grouped.set(item.series_id, []);
    grouped.get(item.series_id).push(item);
  }
  const folders = series.filter(
    (entry) =>
      matches(entry.title) ||
      grouped.get(entry.id)?.some((item) => matches(item.title)),
  );
  const singles = items.filter(
    (item) => !item.series_id && matches(item.title),
  );
  return (
    <>
      <div className="folder-heading">
        <h1>Library</h1>
        <details className="folder-add">
          <summary className="folder-primary">+ Add</summary>
          <div className="folder-menu">
            <FolderDialog trigger="New series" title="New series">
              <NewSeriesForm />
            </FolderDialog>
            <Link href="/admin/library/new">Single item</Link>
          </div>
        </details>
      </div>
      {saved && <p role="status">Library updated.</p>}
      <GroupBanner
        items={items}
        series={series}
        groupedCategory={groupedCategory}
      />
      <label className="folder-search">
        Search Library
        <input
          type="search"
          maxLength={120}
          value={search}
          onChange={(event) => {
            setSearch(event.target.value);
            setLimit(20);
            setFolderLimit(20);
          }}
          placeholder="Search titles"
        />
      </label>
      <section>
        <h2>Series</h2>
        <ul className="folder-list">
          {folders.slice(0, folderLimit).map((entry) => (
            <li key={entry.id} className="folder-row">
              <Link className="folder-open" href={folderHref(entry.id)}>
                <svg
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  aria-hidden="true"
                >
                  <path d="M3 7a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v10H3z" />
                </svg>
                <span className="folder-row-text">
                  <strong title={entry.title}>{entry.title}</strong>
                  <span className="folder-meta">
                    <FolderSummary items={grouped.get(entry.id) || []} />
                  </span>
                </span>
              </Link>
              <StatusDot published={entry.is_published} />
              <Link
                href={folderHref(entry.id) + "?add=1"}
                aria-label={"Add lessons to " + entry.title}
              >
                + Lesson
              </Link>
              <Link
                className="folder-chevron"
                href={folderHref(entry.id)}
                aria-label={"Open " + entry.title}
              >
                ›
              </Link>
            </li>
          ))}
        </ul>
        {!folders.length && (
          <p>
            {term
              ? "No series match your search."
              : "No series yet. Tap + Add, then New series."}
          </p>
        )}
        {folders.length > folderLimit && (
          <button onClick={() => setFolderLimit(folderLimit + 20)}>
            Show more series
          </button>
        )}
      </section>
      <section>
        <h2>Single items</h2>
        <FolderItems items={singles.slice(0, limit)} series={series} />
        {!singles.length && (
          <p>
            {term
              ? "No single items match your search."
              : "No single items yet. Tap + Add, then Single item."}
          </p>
        )}
        {singles.length > limit && (
          <button onClick={() => setLimit(limit + 20)}>Show more items</button>
        )}
      </section>
    </>
  );
}

export function FolderItems({ items, series = [], folder }) {
  const router = useRouter();
  const drag = useRef(null);
  const lock = useRef(false);
  const [order, setOrder] = useState(null);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const byId = new Map(items.map((item) => [item.id, item]));
  const before = items.map((item) => item.id);
  const visible = (order || before).map((id) => byId.get(id)).filter(Boolean);
  const [limit, setLimit] = useState(20);
  async function move(from, to) {
    if (
      !folder ||
      lock.current ||
      from === to ||
      from < 0 ||
      to < 0 ||
      to >= before.length
    )
      return;
    lock.current = true;
    setError("");
    setNote("");
    const next = [...before];
    next.splice(to, 0, next.splice(from, 1)[0]);
    setOrder(next);
    try {
      const form = new FormData();
      for (const [key, value] of Object.entries({
        id: folder,
        action: "reorder",
        expectedOrder: before.join(","),
        items: next.join(","),
      }))
        form.set(key, value);
      const result = await saveSeries(null, form);
      if (!result.ok) throw Error(result.error);
      setNote("Order saved.");
      router.refresh();
    } catch (failure) {
      setError(failure.message);
      setOrder(null);
    } finally {
      lock.current = false;
    }
  }
  return (
    <>
      {error && <p role="alert">{error}</p>}
      <span className="sr-only" role="status">
        {note}
      </span>
      <ul className="folder-list">
        {visible
          .slice(0, folder ? limit : visible.length)
          .map((item, index) => (
            <li
              className="folder-row"
              key={item.id}
              onDragOver={(event) => {
                if (drag.current !== null) event.preventDefault();
              }}
              onDrop={(event) => {
                if (drag.current === null) return;
                event.preventDefault();
                move(drag.current, index);
                drag.current = null;
              }}
            >
              {folder && (
                <span
                  className="folder-handle"
                  draggable={!order}
                  title="Drag to reorder"
                  onDragStart={(event) => {
                    drag.current = index;
                    event.dataTransfer.setData("text/plain", item.id);
                    event.dataTransfer.effectAllowed = "move";
                  }}
                  onDragEnd={() => {
                    drag.current = null;
                  }}
                >
                  ⠿ {index + 1}
                </span>
              )}
              <span className="folder-row-text">
                <strong title={item.title}>{item.title}</strong>
                <span className="folder-meta">
                  {!folder &&
                    (item.kind === "lesson" ? "Lesson · " : "Material · ")}
                  <time dateTime={item.item_date}>{date(item.item_date)}</time>
                </span>
              </span>
              <StatusDot published={item.is_published} />
              <LibraryActions
                item={item}
                preview={Boolean(libraryPreview(item))}
                series={series}
                folder={folder}
                moveUp={index > 0 ? () => move(index, index - 1) : null}
                moveDown={
                  index < visible.length - 1
                    ? () => move(index, index + 1)
                    : null
                }
              />
            </li>
          ))}
      </ul>
      {folder && !visible.length && (
        <p>No lessons yet. Tap + Add lessons to get started.</p>
      )}
      {folder && visible.length > limit && (
        <button onClick={() => setLimit(limit + 20)}>Show more lessons</button>
      )}
    </>
  );
}
