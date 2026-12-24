import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  getPublicLibraryItems,
  getPublicSeries,
} from "../../../../lib/content";
import { pageMetadata } from "../../../../lib/site-metadata";
import {
  seriesHref,
  seriesItemOrder,
  seriesCountLabel,
} from "../../../../lib/series.mjs";
import LibraryRow from "../../../../components/LibraryRow";
import {
  SeriesStart,
  SeriesViewer,
} from "../../../../components/PublicLibraryActions";
import { SectionHero } from "../../../../components/ui";
import "../../../../components/library.css";
import "../../public-library.css";

export async function generateMetadata({ params }) {
  const { slug } = await params;
  const entry = (await getPublicSeries()).find((item) => item.slug === slug);
  return pageMetadata(
    entry?.title ?? "Library series",
    entry?.description || "Cluster 6 Library series.",
    seriesHref(slug),
  );
}

export default async function SeriesPage({ params }) {
  const { slug } = await params;
  const [catalog, items] = await Promise.all([
    getPublicSeries(),
    getPublicLibraryItems(),
  ]);
  const entry = catalog.find((item) => item.slug === slug);
  if (!entry) notFound();
  const members = items
    .filter((item) => item.seriesId === entry.id)
    .sort(seriesItemOrder);
  const count = seriesCountLabel(members);
  const firstLesson = members.find((item) => item.kind === "lesson");
  return (
    <div className="library public-library">
      <Link className="action" href="/library">
        ← Library
      </Link>
      <SectionHero>{entry.title}</SectionHero>
      <div className="library-series-intro">
        <span className="library-file-tile" aria-hidden="true">
          {entry.cover ? (
            <Image
              src={entry.cover}
              width={58}
              height={58}
              alt=""
              unoptimized
            />
          ) : (
            entry.title
              .split(/\s+/)
              .slice(0, 2)
              .map((word) => word[0])
              .join("")
              .toUpperCase()
          )}
        </span>
        {entry.description && <p>{entry.description}</p>}
        <p className="library-row-meta">
          {entry.speaker && <span>{entry.speaker}</span>}
          <span>{count || "No published items"}</span>
        </p>
      </div>
      <SeriesViewer items={members}>
        {firstLesson && <SeriesStart id={firstLesson.id} />}
        <ol className="public-library-list">
          {members.map((item, index) => (
            <LibraryRow key={item.id} item={item} position={index + 1} />
          ))}
        </ol>
      </SeriesViewer>
    </div>
  );
}
