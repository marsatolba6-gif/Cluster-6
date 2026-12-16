import "./roster.css";
import { getPeople, levels } from "../../lib/content";
import DataTable from "../../components/DataTable";
import { SectionHero } from "../../components/ui";
export default async function Page() {
  const people = await getPeople();
  return (
    <>
      <SectionHero>
        Leadership <em>data.</em>
      </SectionHero>
      <DataTable people={people} levels={levels} />
    </>
  );
}
