import { pageMetadata } from "../../lib/site-metadata";
import { getLessons } from "../../lib/content";
import Lessons from "../../components/Lessons";
import Library from "../../components/Library";

export const metadata = pageMetadata(
  "Lessons",
  "Browse weekly Cluster 6 teaching notes, lesson dates and reference links.",
  "/lessons",
);

export default async function Page() {
  const lessons = await getLessons();
  return (
    <Library
      section="lessons"
      chapter="II"
      count={lessons.length}
      unit="lesson"
      title={
        <>
          Weekly <em>lessons.</em>
        </>
      }
    >
      <Lessons lessons={lessons} />
    </Library>
  );
}
