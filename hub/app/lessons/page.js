import { getLessons } from "../../lib/content";
import Lessons from "../../components/Lessons";
import { SectionHero } from "../../components/ui";
export default async function Page() {
  const lessons = await getLessons();
  return (
    <>
      <SectionHero count={lessons.length} unit="lesson">
        Weekly <em>lessons.</em>
      </SectionHero>
      {lessons.length ? (
        <Lessons lessons={lessons} />
      ) : (
        <p className="empty">No lessons yet.</p>
      )}
    </>
  );
}
