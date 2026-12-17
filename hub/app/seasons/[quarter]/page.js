import { pageMetadata } from "../../../lib/site-metadata";
import { notFound } from "next/navigation";
import Link from "next/link";
import { SectionHero, date } from "../../../components/ui";
import GrowthLadder from "../../../components/GrowthLadder";
import { Figure } from "../../../components/ReportControls";
import { getEvents, getReportInputs, levels } from "../../../lib/content";
import { day, seasonReport } from "../../../lib/report.mjs";
import "../../report.css";
import "./season.css";

const metrics = [
  ["New people", "Records added, including people later archived."],
  [
    "Level moves",
    "Upward changes, including repeat moves. First assignments excluded.",
  ],
  ["Lessons dated", "Lesson dates on file. Attendance is unverified."],
  ["Materials added", "Resources added, regardless of download count."],
  [
    "Events held",
    "Scheduled events whose end time has passed. Attendance is unverified.",
  ],
];
const quarters = ["First", "Second", "Third", "Fourth"];
export async function generateMetadata({ params }) {
  const { quarter } = await params;
  if (!/^q[1-4]$/.test(quarter))
    return pageMetadata(
      "Season unavailable",
      "This Cluster 6 season could not be found.",
    );
  const label = quarter.toUpperCase();
  return pageMetadata(
    label + " season",
    "Browse " +
      label +
      " leadership totals, lessons and materials for Cluster 6.",
    "/seasons/" + quarter,
  );
}
function Resources({ title, items, href }) {
  return (
    <section>
      <h2>{title}</h2>
      {items.length ? (
        <ul>
          {items.map((item) => (
            <li key={item.id}>
              <a href={item.link}>
                <span>{item.title}</span>
                <span aria-hidden="true">↗</span>
              </a>
              <small>{date(item.lesson_date || item.created_at)}</small>
            </li>
          ))}
        </ul>
      ) : null}
      <Link className="action" href={href}>
        All {title.toLowerCase()} →
      </Link>
    </section>
  );
}
export default async function Season({ params }) {
  const { quarter } = await params;
  if (!/^q[1-4]$/.test(quarter)) notFound();
  const q = Number(quarter[1]);
  const now = Date.now();
  const [inputs, events] = await Promise.all([
    getReportInputs(day(now).slice(0, 4)),
    getEvents(),
  ]);
  const season = seasonReport(inputs, events, levels, now, q);
  const status = season.future
    ? "Upcoming"
    : season.current
      ? "In progress"
      : "Past quarter";
  const windowEnd = season.future ? season.end : season.asOf;
  return (
    <div className="season-page">
      <SectionHero>
        {quarters[q - 1]} <em>quarter.</em>
      </SectionHero>
      <nav aria-label="Choose quarter" className="quarter-picker">
        {[1, 2, 3, 4].map((n) => (
          <Link
            key={n}
            href={"/seasons/q" + n}
            aria-current={n === q ? "page" : undefined}
          >
            Q{n}
          </Link>
        ))}
        <Link href="/#seasons" className="accent">
          All seasons ↑
        </Link>
      </nav>
      <p className="window">
        <span className="accent">{status}</span> · {date(season.start)} –{" "}
        {date(windowEnd)} · Manila time
      </p>
      <section aria-label="Quarter totals" className="story season-totals">
        {metrics.map(([name, copy], i) => (
          <article key={name}>
            <h2>{name}</h2>
            <strong>
              <Figure
                value={season.counts[i]}
                emptyLabel="No records yet"
                showEmptyLabel
              />
            </strong>
            {season.counts[i] !== null && <p>{copy}</p>}
          </article>
        ))}
      </section>
      {season.ladder.some(Boolean) && (
        <section className="story">
          <div className="report-heading">
            <div className="label">Q{q} / Growth ladder</div>
            <h2>
              Levels on <em>record.</em>
            </h2>
            <p>
              {season.future
                ? "Reporting begins when the quarter opens."
                : season.current
                  ? "Active people by assigned level as of today."
                  : "Levels at quarter end, reconstructed from creation dates and recorded changes. Includes people archived since registration."}
            </p>
          </div>
          <GrowthLadder levels={levels} counts={season.ladder}>
            People on record, not a measure of discipleship outcomes. Unassigned
            levels are excluded. Bars scale to the largest group in this
            quarter.
          </GrowthLadder>
        </section>
      )}
      <div className="season-resources">
        <Resources title="Lessons" items={season.lessons} href="/lessons" />
        <Resources
          title="Materials"
          items={season.materials}
          href="/materials"
        />
      </div>
      <footer>
        <Link href="/#seasons" className="accent">
          ← Back to seasons
        </Link>
        {q < 4 && (
          <Link href={"/seasons/q" + (q + 1)} className="accent">
            Q{q + 1} →
          </Link>
        )}
      </footer>
    </div>
  );
}
