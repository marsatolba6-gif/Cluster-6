import Form from "next/form";
import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { identity } from "../../lib/admin";
import { getPublicLibraryItems } from "../../lib/content";
import { demoEnabled } from "../../lib/demo.mjs";
import { libraryEnabled, sourceLabels } from "../../lib/library-config.mjs";
import { pageMetadata } from "../../lib/site-metadata";
import PublicLibraryActions from "../../components/PublicLibraryActions";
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
const normalize = (text) =>
  String(text || "")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase();

function filterHref({ kind, category, q }) {
  const params = new URLSearchParams();
  if (kind) params.set("kind", kind);
  if (category) params.set("category", category);
  if (q) params.set("q", q);
  return "/library" + (params.size ? "?" + params.toString() : "");
}

function typeLabel(item) {
  if (item.source !== "upload") return sourceLabels[item.source] || "Link";
  if (item.mime === "application/pdf") return "PDF";
  if (item.mime?.startsWith("image/")) return "Image";
  if (
    item.mime === "application/msword" ||
    item.mime?.includes("wordprocessingml")
  )
    return "Word";
  return "File";
}

function sizeLabel(item) {
  const parts = [];
  if (item.pages > 0)
    parts.push(item.pages + (item.pages === 1 ? " page" : " pages"));
  if (item.bytes > 0) {
    const bytes = Number(item.bytes);
    if (bytes < 1024) parts.push(bytes + " B");
    else if (bytes < 1048576) parts.push(Math.round(bytes / 1024) + " KB");
    else parts.push((bytes / 1048576).toFixed(1) + " MB");
  }
  return parts.join(" · ");
}

function LibraryRow({ item }) {
  const type = typeLabel(item);
  const details = sizeLabel(item);
  return (
    <li className="public-library-row" id={item.kind + "-" + item.id}>
      <span className="library-file-tile" aria-hidden="true">
        {item.thumbnail ? (
          <Image
            src={item.thumbnail}
            alt=""
            width={58}
            height={58}
            unoptimized
          />
        ) : (
          type
        )}
      </span>
      <div className="library-row-text">
        <h2>{item.title}</h2>
        <div className="library-row-meta">
          <span className="library-chip">
            {item.kind === "lesson" ? "Lesson" : "Material"}
          </span>
          {item.category && (
            <span className="library-chip">{item.category}</span>
          )}
          {item.pinned && <span>Pinned</span>}
          <time dateTime={item.itemDate}>{date(item.itemDate)}</time>
          {item.kind === "lesson" && item.speaker && (
            <span>{item.speaker}</span>
          )}
          <span>{type}</span>
          {details && <span>{details}</span>}
        </div>
        {item.description && <p>{item.description}</p>}
      </div>
      <PublicLibraryActions {...item} />
    </li>
  );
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
  const items = await getPublicLibraryItems();
  const scoped = items.filter((item) => !kind || item.kind === kind);
  const categoryNames = [
    ...new Set(scoped.map((item) => item.category).filter(Boolean)),
  ].sort((a, b) => a.localeCompare(b));
  const displayedCategories =
    category && !categoryNames.includes(category)
      ? [...categoryNames, category]
      : categoryNames;
  const term = normalize(q);
  const shown = scoped
    .filter(
      (item) =>
        (!category || item.category === category) &&
        normalize(
          [item.title, item.description, item.speaker, item.category].join(" "),
        ).includes(term),
    )
    .sort(
      (a, b) =>
        Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)) ||
        b.itemDate.localeCompare(a.itemDate) ||
        a.title.localeCompare(b.title) ||
        a.id.localeCompare(b.id),
    );

  const adding =
    !items.length &&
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
      {shown.length ? (
        <ul className="public-library-list">
          {shown.map((item) => (
            <LibraryRow key={item.id} item={item} />
          ))}
        </ul>
      ) : (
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
