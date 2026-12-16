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
      {people.length ? (
        <DataTable people={people} levels={levels} />
      ) : (
        <p className="empty">No records yet</p>
      )}
    </>
  );
}
