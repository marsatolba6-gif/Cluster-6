import Link from "next/link";
import {
  getAnnouncements,
  getEvents,
  getPhotoCount,
  getReportInputs,
  levels,
} from "../lib/content";
import { EditorialLabel, SectionHero, Stamp, date } from "../components/ui";

import { report } from "../lib/report.mjs";
import HomeReport from "../components/HomeReport";
import { YearSwitcher } from "../components/ArchiveStories";
import { Figure, Hint } from "../components/ReportControls";
import "./report.css";
import Events, { BulletinEmpty, isUpcomingEvent } from "../components/Events";
import { identity } from "../lib/admin";
import { getGoals } from "../lib/goals";
import { demoEnabled } from "../lib/demo.mjs";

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
  const [announcements, events, photos, inputs, goals] = await Promise.all([
    getAnnouncements(),
    getEvents(),
    getPhotoCount(),
    getReportInputs(),
    getGoals(),
  ]);
  const data = report({ ...inputs, goals }, events, levels, now, year);
  const canAdd =
    (!announcements.length ||
      !events.some((event) => isUpcomingEvent(event, now))) &&
    !demoEnabled() &&
    (await identity())?.role === "Admin";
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
              <Link className="home-primary" href="#ladder">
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
            {(data.next || announcements.length > 0) && (
              <div className="brief">
                {data.next && (
                  <Link href={"#event-" + data.next.id}>
                    <small>Next gathering</small>
                    <span>
                      {date(data.next.start, {
                        month: "short",
                        day: "numeric",
                      })}{" "}
                      · {data.next.title}
                    </span>
                  </Link>
                )}
                {announcements.length > 0 && (
                  <Link href={"#post-" + announcements[0].id}>
                    <small>Latest announcement</small>
                    <span>{announcements[0].title}</span>
                  </Link>
                )}
              </div>
            )}
            <p className="snapshot-note">
              {data.total
                ? "Active records only, excluding archived people."
                : "Active people appear here as they join the roster."}
            </p>
          </section>
        </div>
        {(!data.total ||
          !announcements.length ||
          !events.length ||
          data.annual.includes(null)) && (
          <p className="records-note">Records appear here as they're added.</p>
        )}
      </section>
      <section className="bulletin" id="bulletins" aria-label="Bulletins">
        <EditorialLabel index="02">Bulletins</EditorialLabel>
        <div className="bulletin-columns">
          <section id="announcements">
            <h2>
              Announcements{" "}
              {announcements.length > 0 && (
                <span title="Published posts only">{announcements.length}</span>
              )}
            </h2>
            {!announcements.length && (
              <BulletinEmpty
                kind="announcements"
                copy="Cluster updates will appear here when published."
                canAdd={canAdd}
              />
            )}
            {[...announcements]
              .sort((a, b) => b.date.localeCompare(a.date))
              .map((a) => (
                <article className="record" id={"post-" + a.id} key={a.id}>
                  <Stamp value={a.date} />
                  <div>
                    <h3>
                      {a.important && (
                        <span className="dot" title="Important">
                          <span className="sr-only">Important. </span>
                        </span>
                      )}
                      {a.title}
                    </h3>
                    <p>{a.description}</p>
                  </div>
                </article>
              ))}
          </section>
          <Events events={events} now={now} canAdd={canAdd} />
        </div>
      </section>
      <HomeReport
        data={data}
        levels={levels}
        counts={[
          inputs.materials.length,
          inputs.lessons.length,
          photos,
          data.total,
        ]}
        now={now}
      />
    </div>
  );
}
