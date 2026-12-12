import lessons from "../../data/lessons";
import Lessons from "../../components/Lessons";
import { SectionHero } from "../../components/ui";
export default function Page() {
  return (
    <>
      <SectionHero>
        Weekly <em>lessons.</em>
      </SectionHero>
      <Lessons lessons={lessons} />
    </>
  );
}
