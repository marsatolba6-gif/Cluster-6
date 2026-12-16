import { getLessons } from "../../lib/content";
import Lessons from "../../components/Lessons";
import Library from "../../components/Library";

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
