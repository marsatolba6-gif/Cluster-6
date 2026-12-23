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
  seriesStats,
} from "../../../../lib/series.mjs";
import LibraryRow from "../../../../components/LibraryRow";
import { SeriesViewer } from "../../../../components/PublicLibraryActions";
import { SectionHero, date } from "../../../../components/ui";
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
  const { count, first, last } = seriesStats(members);
  return (
    <div className="library public-library">
      <Link className="action" href="/library">
        ← Library
      </Link>
      <SectionHero>{entry.title}</SectionHero>
      <div className="library-series-intro">
        {entry.cover && (
          <span className="library-file-tile">
            <Image
              src={entry.cover}
              width={58}
              height={58}
              alt=""
              unoptimized
            />
          </span>
        )}
        {entry.description && <p>{entry.description}</p>}
        <p className="library-row-meta">
          {entry.speaker && <span>{entry.speaker}</span>}
          <span>{count || "No published items"}</span>
          {first && (
            <span>
              {date(first)}
              {first !== last && " – " + date(last)}
            </span>
          )}
        </p>
      </div>
      <SeriesViewer items={members}>
        <ol className="public-library-list">
          {members.map((item, index) => (
            <LibraryRow key={item.id} item={item} position={index + 1} />
          ))}
        </ol>
      </SeriesViewer>
    </div>
  );
}
