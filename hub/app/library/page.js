import Form from "next/form";
import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { identity } from "../../lib/admin";
import { getPublicLibraryItems, getPublicSeries } from "../../lib/content";
import { demoEnabled } from "../../lib/demo.mjs";
import { libraryEnabled } from "../../lib/library-config.mjs";
import { pageMetadata } from "../../lib/site-metadata";
import LibraryRow from "../../components/LibraryRow";
import LibraryDeepLink from "../../components/LibraryDeepLink";
import {
  normalizeLibraryText as normalize,
  seriesHref,
  seriesStats,
} from "../../lib/series.mjs";
import { SectionHero, date } from "../../components/ui";
import "../../components/library.css";
import "./public-library.css";

export const metadata = pageMetadata(
  "Library",
  "Browse Cluster 6 teaching notes, guides, and shared resources.",
  "/library",
);

const kinds = [
  ["", "All"],
  ["lesson", "Lessons"],
  ["material", "Materials"],
];
const readFilter = (value, limit) =>
  typeof value === "string" ? value.trim().slice(0, limit) : "";
function filterHref({ kind, category, q }) {
  const params = new URLSearchParams();
  if (kind) params.set("kind", kind);
  if (category) params.set("category", category);
  if (q) params.set("q", q);
  return "/library" + (params.size ? "?" + params.toString() : "");
}

export default async function Page({ searchParams }) {
  const query = await searchParams;
  if (query.tab === "photos") redirect("/photos");
  if (!query.kind && ["lessons", "materials"].includes(query.tab))
    redirect("/library?kind=" + query.tab.slice(0, -1));

  const kind = kinds.some(([value]) => value === query.kind) ? query.kind : "";
  const q = readFilter(query.q, 120);
  const category = readFilter(query.category, 120);
  const filters = { kind, q, category };
  const [items, series] = await Promise.all([
    getPublicLibraryItems(),
    getPublicSeries(),
  ]);
  const byId = new Map(series.map((entry) => [entry.id, entry]));
  const grouped = new Map();
  for (const item of items) {
    if (!item.seriesId) continue;
    if (!grouped.has(item.seriesId)) grouped.set(item.seriesId, []);
    grouped.get(item.seriesId).push(item);
  }
  const aliases = items
    .filter((item) => byId.has(item.seriesId))
    .map((item) => [
      item.kind + "-" + item.id,
      seriesHref(byId.get(item.seriesId).slug),
    ]);
  const scoped = items.filter((item) => !kind || item.kind === kind);
  const categoryNames = [
    ...new Set(scoped.map((item) => item.category).filter(Boolean)),
  ].sort((a, b) => a.localeCompare(b));
  const displayedCategories =
    category && !categoryNames.includes(category)
      ? [...categoryNames, category]
      : categoryNames;
  const term = normalize(q);
  const eligible = scoped.filter(
    (item) => !category || item.category === category,
  );
  const matches = (item) =>
    normalize(
      [item.title, item.description, item.speaker, item.category].join(" "),
    ).includes(term);
  const eligibleIds = new Set(eligible.map((item) => item.id));
  const shownSeries = series.filter((entry) => {
    const members = (grouped.get(entry.id) ?? []).filter((item) =>
      eligibleIds.has(item.id),
    );
    return (
      (members.length || (!kind && !category && !grouped.has(entry.id))) &&
      (!term || normalize(entry.title).includes(term) || members.some(matches))
    );
  });
  const shown = eligible
    .filter((item) => (term ? matches(item) : !item.seriesId))
    .sort(
      (a, b) =>
        Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)) ||
        b.itemDate.localeCompare(a.itemDate) ||
        a.title.localeCompare(b.title) ||
        a.id.localeCompare(b.id),
    );

  const adding =
    !items.length &&
    !series.length &&
    libraryEnabled() &&
    !demoEnabled() &&
    (await identity())?.role === "Admin";
  return (
    <div className="library public-library">
      <SectionHero>
        The <em>library.</em>
      </SectionHero>
      <nav aria-label="Library sections" className="library-index">
        {kinds.map(([key, label]) => (
          <Link
            key={key}
            aria-current={key === kind ? "page" : undefined}
            href={filterHref({ kind: key, q })}
          >
            {label}
          </Link>
        ))}
      </nav>
      <Form
        action="/library"
        className="library-public-search"
        role="search"
        aria-label="Search Library"
      >
        {kind && <input type="hidden" name="kind" value={kind} />}
        {category && <input type="hidden" name="category" value={category} />}
        <label className="sr-only" htmlFor="library-query">
          Search Library
        </label>
        <input
          id="library-query"
          name="q"
          type="search"
          defaultValue={q}
          maxLength={120}
          placeholder="Search the library"
        />
        <button className="accent" type="submit">
          Search
        </button>
      </Form>
      {displayedCategories.length > 0 && (
        <nav className="library-categories" aria-label="Filter by category">
          {["", ...displayedCategories].map((name) => (
            <Link
              key={name}
              className="library-chip"
              aria-current={category === name ? "true" : undefined}
              href={filterHref({ ...filters, category: name })}
            >
              {name || "All categories"}
            </Link>
          ))}
        </nav>
      )}
      <LibraryDeepLink aliases={aliases} />
      {shownSeries.length > 0 && (
        <section className="library-section">
          <h2>Series</h2>
          <ul className="public-library-list">
            {shownSeries.map((entry) => {
              const stats = seriesStats(grouped.get(entry.id) ?? []);
              return (
                <li key={entry.id}>
                  <Link
                    className="library-series-row"
                    href={seriesHref(entry.slug)}
                  >
                    <span className="library-file-tile" aria-hidden="true">
                      {entry.cover ? (
                        <Image
                          alt=""
                          src={entry.cover}
                          width={58}
                          height={58}
                          unoptimized
                        />
                      ) : (
                        "Series"
                      )}
                    </span>
                    <div className="library-row-text">
                      <h2>{entry.title}</h2>
                      <div className="library-row-meta">
                        <span>{stats.count || "No published items"}</span>
                        {stats.first && (
                          <span>
                            {date(stats.first)}
                            {stats.last !== stats.first &&
                              " – " + date(stats.last)}
                          </span>
                        )}
                        {entry.speaker && <span>{entry.speaker}</span>}
                      </div>
                    </div>
                    <span className="accent" aria-hidden="true">
                      ›
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      )}
      {shown.length > 0 && (
        <section className="library-section">
          <h2>{term ? "Matching items" : "Standalone"}</h2>
          <ul className="public-library-list">
            {shown.map((item) => (
              <LibraryRow
                key={item.id}
                item={item}
                group={byId.get(item.seriesId)}
              />
            ))}
          </ul>
        </section>
      )}
      {!shown.length && !shownSeries.length && (
        <div className="library-empty">
          <p className="empty">
            {q || category
              ? "No items match these filters."
              : "Published lessons and materials will appear here."}
          </p>
          {(q || category) && (
            <Link className="action" href={filterHref({ kind })}>
              Clear filters →
            </Link>
          )}
          {adding && (
            <Link
              className="action"
              href={"/admin/library/new" + (kind ? "?kind=" + kind : "")}
              prefetch={false}
            >
              Add first record →
            </Link>
          )}
        </div>
      )}
    </div>
  );
}
