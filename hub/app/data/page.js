import { pageMetadata } from "../../lib/site-metadata";
import "../report.css";
import "./roster.css";
import Link from "next/link";
import {
  getPeople,
  getLevelMoveNames,
  getRosterReportInputs,
  levels,
} from "../../lib/content";
import { levelCounts, rosterTimeline } from "../../lib/report.mjs";
import DataTable from "../../components/DataTable";
import LevelTimeline from "../../components/LevelTimeline";
import { YearSwitcher } from "../../components/ArchiveStories";
import { AnnualLadder } from "../../components/GrowthLadder";
import { SectionHero, date } from "../../components/ui";

export const metadata = pageMetadata(
  "Data",
  "Explore the active Cluster 6 roster, assigned levels and recorded leadership changes.",
  "/data",
);

async function Roster({ asOf }) {
  const people = await getPeople();
  const counts = levelCounts(people, levels);
  return (
    <>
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
      {people.length > 0 ? (
        <DataTable people={people} levels={levels} />
      ) : (
        <p className="empty">No active people are on the roster yet.</p>
      )}
    </>
  );
}

const tabs = [
  ["roster", "Roster"],
  ["levels", "Levels over time"],
  ["changes", "Changes"],
];

function tabHref(tab, year) {
  if (tab === "roster") return "/data";
  const params = new URLSearchParams({ tab });
  if (year) params.set("year", year);
  return "/data?" + params;
}

async function Changes({ moves }) {
  const names = await getLevelMoveNames(
    moves.map(({ person_id }) => person_id),
  );
  if (!names)
    return <p className="empty">Sign in to browse named level changes.</p>;
  if (!moves.length)
    return (
      <p className="empty">
        No changes between assigned levels dated in this year yet.
      </p>
    );

  return (
    <>
      <p className="fine data-changes-note">
        Newest effective date first, Manila time. Includes upward and downward
        moves, including those of people later archived.
      </p>
      <ol className="data-changes">
        {moves.map((move, index) => (
          <li key={move.person_id + ":" + move.changed_at + ":" + index}>
            <time dateTime={move.date}>{date(move.date)}</time>
            <span>{names.get(move.person_id) ?? "Name unavailable"}</span>
            <span>
              {move.from_level} <span aria-hidden="true">→</span>
              <span className="sr-only">to</span> {move.to_level}
            </span>
          </li>
        ))}
      </ol>
    </>
  );
}

export default async function Page({ searchParams }) {
  const query = await searchParams;
  const tab = tabs.some(([id]) => id === query.tab) ? query.tab : "roster";
  const now = Date.now();
  const timeline =
    tab === "roster"
      ? null
      : rosterTimeline(await getRosterReportInputs(), levels, now, query.year);

  return (
    <>
      <SectionHero>
        Leadership <em>data.</em>
      </SectionHero>
      <nav className="data-tabs" aria-label="Roster views">
        {tabs.map(([id, label]) => (
          <Link
            key={id}
            href={tabHref(id, timeline?.year)}
            aria-current={id === tab ? "page" : undefined}
            prefetch={id === "changes" ? false : undefined}
          >
            {label}
          </Link>
        ))}
      </nav>
      {tab === "roster" ? (
        <Roster asOf={now} />
      ) : (
        <section
          className="data-timeline"
          aria-labelledby="data-timeline-title"
        >
          <div className="report-heading">
            <div className="label">Roster archive / {timeline.year}</div>
            <h2 id="data-timeline-title">
              {tab === "levels" ? "Levels over time" : "Changes"}
            </h2>
          </div>
          <YearSwitcher
            years={timeline.years}
            year={timeline.year}
            path="/data"
            tab={tab}
          />
          {tab === "levels" ? (
            <LevelTimeline
              key={timeline.year}
              months={timeline.months}
              levels={levels}
            />
          ) : (
            <Changes moves={timeline.moves} />
          )}
        </section>
      )}
    </>
  );
}
