import { pageMetadata } from "../../lib/site-metadata";
import { getLessons, getMaterials, getPhotos } from "../../lib/content";
import Gallery from "../../components/Gallery";
import Lessons from "../../components/Lessons";
import Library from "../../components/Library";
import Materials from "../../components/Materials";

export const metadata = pageMetadata(
  "Library",
  "Browse Cluster 6 materials, weekly lessons and gathering photos.",
  "/library",
);

export default async function Page({ searchParams }) {
  const { tab } = await searchParams;
  let section = "materials";
  let unit = "resource";
  let chapter = "I";
  let records;
  let content;

  switch (tab) {
    case "lessons":
      section = "lessons";
      unit = "lesson";
      chapter = "II";
      records = await getLessons();
      content = <Lessons lessons={records} />;
      break;
    case "photos":
      section = "photos";
      unit = "photo";
      chapter = "III";
      records = await getPhotos();
      content = <Gallery photos={records} />;
      break;
    default:
      records = await getMaterials();
      content = <Materials materials={records} />;
  }

  return (
    <Library
      section={section}
      chapter={chapter}
      count={records.length}
      unit={unit}
      title={
        <>
          The <em>library.</em>
        </>
      }
    >
      {content}
    </Library>
  );
}
