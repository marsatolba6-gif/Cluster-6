import { pageMetadata } from "../../lib/site-metadata";
import "../report.css";
import "./roster.css";
import { getPeople, levels } from "../../lib/content";
import { levelCounts } from "../../lib/report.mjs";
import DataTable from "../../components/DataTable";
import { AnnualLadder } from "../../components/GrowthLadder";
import { SectionHero, date } from "../../components/ui";

export const metadata = pageMetadata(
  "Data",
  "Explore the active Cluster 6 roster, assigned levels and recorded leadership changes.",
  "/data",
);

export default async function Page() {
  const people = await getPeople();
  const asOf = new Date();
  const counts = levelCounts(people, levels);
  return (
    <>
      <SectionHero>
        Leadership <em>data.</em>
      </SectionHero>
      <section
        className="story data-ladder"
        aria-labelledby="data-ladder-title"
      >
        <div className="report-heading">
          <h2 id="data-ladder-title">Growth ladder</h2>
          <p>Data as of {date(asOf)}, Manila time</p>
        </div>
        <AnnualLadder levels={levels} counts={counts} total={people.length}>
          {!people.length
            ? "No records yet. "
            : counts.every((n) => n === null)
              ? "Not yet reported. "
              : ""}
          Counts active people by assigned leadership level. Percentages use the
          full active roster, including people without a level. Archived people
          are excluded.
        </AnnualLadder>
      </section>
      {people.length > 0 && <DataTable people={people} levels={levels} />}
    </>
  );
}
