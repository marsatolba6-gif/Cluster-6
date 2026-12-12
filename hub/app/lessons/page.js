import { getLessons } from "../../lib/content";
import Lessons from "../../components/Lessons";
import { SectionHero } from "../../components/ui";
export default async function Page() {
  const lessons = await getLessons();
  return (
    <>
      <SectionHero>
        Weekly <em>lessons.</em>
      </SectionHero>
      {lessons.length ? <Lessons lessons={lessons} /> : <p>No lessons yet.</p>}
    </>
  );
}
