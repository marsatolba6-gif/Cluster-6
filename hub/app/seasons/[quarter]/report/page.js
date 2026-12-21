import Link from "next/link";
import { notFound } from "next/navigation";
import GrowthLadder from "../../../../components/GrowthLadder";
import { date } from "../../../../components/ui";
import { requiresPassword } from "../../../../lib/access";
import {
  getEvents,
  getLevelMoveNames,
  getReportInputs,
  hasViewerSession,
  levels,
} from "../../../../lib/content";
import { gatheringStatuses } from "../../../../lib/gatherings.mjs";
import { day, seasonReport } from "../../../../lib/report.mjs";
import { rosterSince } from "../../../../lib/roster-input.mjs";
import { pageMetadata } from "../../../../lib/site-metadata";
import PrintButton from "./PrintButton";
import "../../../report.css";
import "./print.css";

export async function generateMetadata({ params }) {
  const { quarter } = await params;
  return pageMetadata(
    "Quarter report",
    "Quarterly leadership and gathering records for Cluster 6.",
    "/seasons/" + quarter + "/report",
  );
}

function ReportSection({ title, children }) {
  return (
    <section>
      <h2>{title}</h2>
      {children}
    </section>
  );
}

export default async function QuarterReport({ params, searchParams }) {
  const { quarter } = await params;
  if (!/^q[1-4]$/.test(quarter)) notFound();
  const query = await searchParams;
  const now = Date.now();
  const [inputs, events, canName] = await Promise.all([
    getReportInputs(),
    getEvents(),
    requiresPassword() && hasViewerSession(),
  ]);
  const season = seasonReport(
    inputs,
    events,
    levels,
    now,
    Number(quarter[1]),
    query.year,
  );
  const start = day(season.start);
  const through = day(season.asOf);
  const within = (value) => value >= start && value <= through;
  const arrivals = inputs.people
    .map((person) => ({
      id: person.id,
      joined: rosterSince(person),
    }))
    .filter(({ joined }) => within(joined))
    .sort((a, b) => a.joined.localeCompare(b.joined));
  const gatherings = events.filter((event) => within(event.date));
  const names =
    canName && query.names === "1"
      ? await getLevelMoveNames([
          ...arrivals.map(({ id }) => id),
          ...season.moves.map(({ person_id }) => person_id),
        ])
      : null;
  const seasonPath = "/seasons/" + quarter;
  const yearQuery = "?year=" + season.year;
  return (
    <article className="quarter-report">
      <header>
        <p className="label">Cluster 6 / Quarter report</p>
        <h1>
          {quarter.toUpperCase()} <em>{season.year}.</em>
        </h1>
        <p>
          {date(season.start)} – {date(season.end)} · Manila time
        </p>
        {!season.future && <p>Records through {date(season.asOf)}.</p>}
      </header>
      <div className="quarter-report-controls">
        <Link
          className="accent inline-flex min-h-11 items-center"
          href={seasonPath + yearQuery}
        >
          ← Back to season
        </Link>
        {canName && (
          <Link
            className="accent inline-flex min-h-11 items-center"
            prefetch={false}
            href={
              seasonPath + "/report" + yearQuery + (names ? "" : "&names=1")
            }
          >
            {names ? "Hide names" : "Include names"}
          </Link>
        )}
        <PrintButton />
      </div>
      <ReportSection title="Growth Ladder">
        <GrowthLadder levels={levels} counts={season.ladder}>
          {season.future
            ? "This quarter has yet to start."
            : season.current
              ? "Active roster by assigned level as of the report date."
              : "Quarter-end levels reconstructed from roster starts and level changes, including people later archived."}
        </GrowthLadder>
      </ReportSection>
      <ReportSection title="New people">
        <p>
          {arrivals.length
            ? arrivals.length + " roster starts in this period."
            : "No roster starts recorded."}
        </p>
        {names && arrivals.length > 0 && (
          <ul>
            {arrivals.map(({ id, joined }) => (
              <li key={id}>
                {names.get(id) ?? "Name unavailable"} · {date(joined)}
              </li>
            ))}
          </ul>
        )}
      </ReportSection>
      <ReportSection title="Level moves">
        <p>
          {season.moves.length
            ? season.moves.length +
              " upward and downward changes between assigned levels."
            : "No level moves recorded."}
        </p>
        {names && season.moves.length > 0 && (
          <ul>
            {season.moves.map((move, index) => (
              <li key={move.person_id + ":" + index}>
                {names.get(move.person_id) ?? "Name unavailable"} ·{" "}
                {move.from_level} to {move.to_level} · {date(move.date)}
              </li>
            ))}
          </ul>
        )}
      </ReportSection>
      <ReportSection title="Lessons">
        {season.lessons.length ? (
          <ul>
            {season.lessons.map((lesson) => (
              <li key={lesson.id}>
                <Link href={lesson.recordHref}>{lesson.title}</Link> ·{" "}
                {date(lesson.lesson_date)}
              </li>
            ))}
          </ul>
        ) : (
          <p>No lessons dated in this quarter yet.</p>
        )}
      </ReportSection>
      <ReportSection title="Gatherings">
        {gatherings.length ? (
          <ul>
            {gatherings.map((event) => (
              <li key={event.id}>
                {event.title} · {date(event.date)} ·{" "}
                {gatheringStatuses[event.gathering_status] ?? "Unreported"}
                {event.gathering_status === "held" &&
                  (event.attendance == null
                    ? " · Attendance unreported"
                    : " · " + event.attendance + " attended")}
              </li>
            ))}
          </ul>
        ) : (
          <p>No gatherings dated in this quarter yet.</p>
        )}
      </ReportSection>
    </article>
  );
}
