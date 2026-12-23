import { seriesHref, seriesItemOrder } from "../../../lib/series.mjs";
import {
  SeasonComparison,
  YearSwitcher,
} from "../../../components/ArchiveStories";
import { pageMetadata } from "../../../lib/site-metadata";
import { notFound } from "next/navigation";
import Link from "next/link";
import { SectionHero, date } from "../../../components/ui";
import GrowthLadder from "../../../components/GrowthLadder";
import { Figure, Hint } from "../../../components/ReportControls";
import {
  getEvents,
  getReportInputs,
  getLevelMoveNames,
  levels,
} from "../../../lib/content";
import {
  quarterMetricHints,
  quarterMetrics,
  seasonReport,
} from "../../../lib/report.mjs";
import "../../report.css";
import "./season.css";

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
function ResourceList({ items }) {
  return (
    <ul>
      {items.map((item) => (
        <li key={item.id}>
          <Link href={item.recordHref}>
            <span>{item.title}</span>
            <span aria-hidden="true">→</span>
          </Link>
          <time dateTime={item.lesson_date || item.created_at}>
            {date(item.lesson_date || item.created_at)}
          </time>
        </li>
      ))}
    </ul>
  );
}

function Resources({ title, items, href, empty, groupSeries = false }) {
  const groups = new Map();
  const standalone = [];
  for (const item of items) {
    if (!groupSeries || !item.series) standalone.push(item);
    else {
      if (!groups.has(item.series.slug)) groups.set(item.series.slug, []);
      groups.get(item.series.slug).push(item);
    }
  }
  return (
    <section>
      <h2>{title}</h2>
      {[...groups].map(([slug, members]) => (
        <div key={slug}>
          <h3>
            <Link className="accent" href={seriesHref(slug)}>
              {members[0].series.title}
            </Link>
          </h3>
          <p className="fine">
            {members.length === 1 ? "1 lesson" : members.length + " lessons"}{" "}
            this quarter
          </p>
          <ResourceList items={members.sort(seriesItemOrder)} />
        </div>
      ))}
      {standalone.length > 0 && (
        <div>
          {groups.size > 0 && <h3>Standalone lessons</h3>}
          <ResourceList items={standalone} />
        </div>
      )}
      {!items.length && <p className="empty">{empty}</p>}
      <Link className="action" href={href}>
        All {title.toLowerCase()} →
      </Link>
    </section>
  );
}
function LevelMoves({ moves, names }) {
  if (!names) return null;
  return (
    <section className="season-moves" aria-labelledby="season-moves-title">
      <h2 id="season-moves-title">Level moves</h2>
      {moves.length ? (
        <>
          <p className="fine">
            Changes between assigned levels are shown by effective date. Quarter
            totals count upward moves.
          </p>
          <ul>
            {moves.map((move, index) => (
              <li key={move.person_id + ":" + move.changed_at + ":" + index}>
                <span>{names.get(move.person_id) ?? "Name unavailable"}</span>
                <span>
                  {move.from_level} <span aria-hidden="true">→</span>
                  <span className="sr-only">to</span> {move.to_level}
                </span>
                <time dateTime={move.date}>{date(move.date)}</time>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <p className="empty">No level moves recorded in this quarter yet.</p>
      )}
    </section>
  );
}

function adjacentQuarter(season, q, direction) {
  const next = q + direction;
  if (next >= 1 && next <= 4) return { q: next, year: season.year };
  const year = String(Number(season.year) + direction).padStart(4, "0");
  if (season.years.includes(year)) return { q: next === 0 ? 4 : 1, year };
  return null;
}

function QuarterArrow({ period, direction, year }) {
  if (!period) return null;
  const target =
    "Q" + period.q + (period.year === year ? "" : " " + period.year);
  const label = direction === -1 ? "Previous quarter" : "Next quarter";
  return (
    <Link
      className="accent"
      href={"/seasons/q" + period.q + "?year=" + period.year}
      aria-label={label + ", " + target}
      rel={direction === -1 ? "prev" : "next"}
    >
      {direction === -1 ? "← " + target : target + " →"}
    </Link>
  );
}

export default async function Season({ params, searchParams }) {
  const { year } = await searchParams;
  const { quarter } = await params;
  if (!/^q[1-4]$/.test(quarter)) notFound();
  const q = Number(quarter[1]);
  const now = Date.now();
  const [inputs, events] = await Promise.all([getReportInputs(), getEvents()]);
  const season = seasonReport(inputs, events, levels, now, q, year);
  const names = await getLevelMoveNames(
    season.moves.map(({ person_id }) => person_id),
  );
  const yearQuery = "?year=" + season.year;
  const status = season.future
    ? "Upcoming"
    : season.current
      ? "In progress"
      : "Past quarter";
  const windowEnd = season.future ? season.end : season.asOf;
  const hasLevels = season.ladder.some((count) => count > 0);
  return (
    <div className="season-page">
      <SectionHero>
        {quarters[q - 1]} <em>quarter.</em>
      </SectionHero>
      <YearSwitcher
        path={"/seasons/" + quarter}
        years={season.years}
        year={season.year}
      />
      <nav aria-label="Choose quarter" className="quarter-picker">
        {[1, 2, 3, 4].map((n) => (
          <Link
            key={n}
            href={"/seasons/q" + n + yearQuery}
            aria-current={n === q ? "page" : undefined}
          >
            Q{n}
          </Link>
        ))}
        <Link href={"/" + yearQuery + "#seasons"} className="accent">
          All seasons ↑
        </Link>
      </nav>
      <p className="window">
        <span className="accent">{status}</span> · {date(season.start)} –{" "}
        {date(windowEnd)} · Manila time
      </p>
      <Link
        className="accent inline-flex min-h-11 items-center"
        href={"/seasons/" + quarter + "/report" + yearQuery}
      >
        Printable quarter report →
      </Link>
      <section aria-label="Quarter totals" className="story season-totals">
        {quarterMetrics.map((name, i) => (
          <article key={name}>
            <h2>
              {name}
              <Hint label={name} inline>
                {quarterMetricHints[i]}
              </Hint>
            </h2>
            <strong>
              <Figure value={season.counts[i]} emptyLabel="No records yet" />
            </strong>
          </article>
        ))}
      </section>
      {season.baseline && (
        <p className="fine">
          Roster baseline: {date(season.baseline.date)}. The first import is
          excluded from new people totals.
        </p>
      )}
      {season.counts.includes(null) && (
        <p className="fine">
          Quarter totals fill in as qualifying records are added.
        </p>
      )}
      <section className="story">
        <div className="report-heading">
          <div className="label">Q{q} / Growth ladder</div>
          <h2>
            Levels on <em>record.</em>
          </h2>
          {hasLevels && (
            <p>
              {season.current
                ? "Active people by assigned level as of today."
                : "Levels at quarter end, reconstructed from roster join dates and effective level changes. Includes people archived since registration."}
            </p>
          )}
        </div>
        <GrowthLadder levels={levels} counts={season.ladder}>
          {hasLevels
            ? "People on record, not a measure of discipleship outcomes. Unassigned levels are excluded. Bars scale to the largest group in this quarter."
            : "The steps fill once assigned levels are on record for this quarter."}
        </GrowthLadder>
      </section>
      <div className="season-resources">
        <Resources
          title="Lessons"
          groupSeries
          items={season.lessons}
          href="/library?kind=lesson"
          empty="No lessons dated in this quarter yet."
        />
        <Resources
          title="Materials"
          items={season.materials}
          href="/library?kind=material"
          empty="No materials added in this quarter yet."
        />
      </div>
      <LevelMoves moves={season.moves} names={names} />
      {season.comparison ? (
        <SeasonComparison comparison={season.comparison} singleRow />
      ) : (
        <section className="season-comparison">
          <h3>Compared with the previous quarter</h3>
          <p className="empty">
            A matched comparison needs records in both quarters.
          </p>
        </section>
      )}
      <footer className="season-footer">
        <nav aria-label="Adjacent quarters">
          <QuarterArrow
            period={adjacentQuarter(season, q, -1)}
            direction={-1}
            year={season.year}
          />
          <QuarterArrow
            period={adjacentQuarter(season, q, 1)}
            direction={1}
            year={season.year}
          />
        </nav>
        <Link href={"/" + yearQuery + "#seasons"} className="accent">
          All seasons ↑
        </Link>
      </footer>
    </div>
  );
}
