import Link from "next/link";
import {
  getEvents,
  getLibraryShelf,
  getPhotos,
  getReportInputs,
  levels,
} from "../lib/content";
import { SectionHero, date } from "../components/ui";

import { report } from "../lib/report.mjs";
import HomeReport from "../components/HomeReport";
import { YearSwitcher } from "../components/ArchiveStories";
import { Figure, Hint } from "../components/ReportControls";
import "./report.css";
import { getGoals } from "../lib/goals";

function HeroArt() {
  return (
    <svg
      className="hero-art"
      viewBox="0 0 1200 550"
      preserveAspectRatio="xMidYMin meet"
      aria-hidden="true"
      focusable="false"
    >
      <path
        className="hero-grid"
        d={Array.from({ length: 13 }, (_, i) => "M" + i * 100 + " 0v550").join(
          " ",
        )}
      />
      <text className="hero-six" x="18" y="575">
        6
      </text>
      <g className="hero-bars">
        {[0, 1, 2, 3, 4].map((step) => (
          <line
            key={step}
            x1={522 + step * 124}
            x2={634 + step * 124}
            y1={430 - step * 79}
            y2={430 - step * 79}
            style={{ "--step": step }}
          />
        ))}
      </g>
    </svg>
  );
}

export default async function Home({ searchParams }) {
  const { year } = await searchParams;
  const now = Date.now();
  const [events, photos, inputs, goals, shelf] = await Promise.all([
    getEvents(),
    getPhotos(),
    getReportInputs(),
    getGoals(),
    getLibraryShelf(),
  ]);
  const data = report({ ...inputs, goals }, events, levels, now, year);
  const rosterStats = [
    ["People", "Everyone with an active roster entry."],
    ["Leaders", "Active roster entries with the Leader role."],
    ["Disciples", "Active roster entries with the Disciple role."],
  ];
  return (
    <div className="editorial-home">
      <section id="overview" aria-label="Overview">
        <div className="overview">
          <HeroArt />
          <div>
            <SectionHero index="01" kicker="Leadership in the making">
              Leadership, <em>recorded.</em>
            </SectionHero>
            <p className="home-story">
              Leadership takes root as people grow in responsibility and make
              room for others to lead.
            </p>
            <div className="home-actions">
              <Link
                className="home-primary"
                href={
                  data.total || data.baseline || data.ladderGoals
                    ? "#ladder"
                    : "#chapters"
                }
              >
                Explore the year <span aria-hidden="true">↓</span>
              </Link>
              <Link className="home-secondary" href="/data">
                See the roster <span aria-hidden="true">→</span>
              </Link>
            </div>
            <YearSwitcher years={data.years} year={data.year} />
          </div>
          <section
            className="snapshot"
            id="active-roster"
            aria-label="Active roster summary"
          >
            <div className="flex justify-between items-center">
              <span className="label">Active roster</span>
              <span className="asof">{date(now)}</span>
            </div>
            <dl>
              {rosterStats.map(([label, hint], i) => (
                <div key={label}>
                  <dt>
                    {label}
                    <Hint label={label} inline>
                      {hint}
                    </Hint>
                  </dt>
                  <dd>
                    <Figure
                      value={[data.total, ...data.roles][i]}
                      emptyLabel="No records yet"
                    />
                  </dd>
                </div>
              ))}
            </dl>
            <Link className="accent" href="/data">
              View roster <span aria-hidden="true">→</span>
            </Link>
            {data.next && (
              <div className="brief">
                <Link href="#standout">
                  <small>Next gathering</small>
                  <span>
                    {date(data.next.start, { month: "short", day: "numeric" })}{" "}
                    · {data.next.title}
                  </span>
                </Link>
              </div>
            )}
            <p className="snapshot-note">
              {data.total
                ? "Active records only, excluding archived people."
                : "Active people appear here as they join the roster."}
            </p>
          </section>
        </div>
      </section>
      <HomeReport
        data={data}
        levels={levels}
        counts={[
          shelf.materials,
          shelf.lessons,
          photos.length,
          data.total,
          shelf.seriesCount,
        ]}
        recent={shelf.recent}
        photos={[...photos]
          .sort(
            (a, b) =>
              (b.takenOn || "").localeCompare(a.takenOn || "") ||
              Date.parse(b.createdAt) - Date.parse(a.createdAt) ||
              a.id.localeCompare(b.id),
          )
          .slice(0, 4)}
        now={now}
      />
    </div>
  );
}
