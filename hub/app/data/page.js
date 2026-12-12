import people, { levels } from "../../data/leadership-data";
import DataTable from "../../components/DataTable";
import { SectionHero } from "../../components/ui";
export default function Page() {
  return (
    <>
      <SectionHero>
        Leadership <em>data.</em>
      </SectionHero>
      <DataTable people={people} levels={levels} />
    </>
  );
}
