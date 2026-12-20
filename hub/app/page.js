import Link from "next/link";
import {
  getAnnouncements,
  getEvents,
  getPhotoCount,
  getReportInputs,
  levels,
} from "../lib/content";
import { SectionHero, Stamp, date } from "../components/ui";

import { report } from "../lib/report.mjs";
import HomeReport from "../components/HomeReport";
import { YearSwitcher } from "../components/ArchiveStories";
import { Figure, Hint } from "../components/ReportControls";
import "./report.css";
import Events from "../components/Events";
export default async function Home({ searchParams }) {
  const { year } = await searchParams;
  const now = Date.now();
  const [announcements, events, photos, inputs] = await Promise.all([
    getAnnouncements(),
    getEvents(),
    getPhotoCount(),
    getReportInputs(),
  ]);
  const data = report(inputs, events, levels, now, year);
  const rosterStats = [
    ["People", "Everyone with an active roster entry."],
    ["Leaders", "Active roster entries with the Leader role."],
    ["Disciples", "Active roster entries with the Disciple role."],
  ];
  return (
    <>
      <section id="overview" aria-label="Overview">
        <div className="overview">
          <div>
            <SectionHero kicker="Leadership in the making">
              Leadership, <em>recorded.</em>
            </SectionHero>
            <p className="home-story">
              Leadership takes root as people grow in responsibility and make
              room for others to lead.
            </p>
            <div className="home-actions">
              <a className="home-primary" href="#ladder">
                Explore the year <span aria-hidden="true">↓</span>
              </a>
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
                  <a href={"#event-" + data.next.id}>
                    <small>Next gathering</small>
                    <span>
                      {date(data.next.start, {
                        month: "short",
                        day: "numeric",
                      })}{" "}
                      · {data.next.title}
                    </span>
                  </a>
                )}
                {announcements.length > 0 && (
                  <a href={"#post-" + announcements[0].id}>
                    <small>Latest announcement</small>
                    <span>{announcements[0].title}</span>
                  </a>
                )}
              </div>
            )}
            <p className="snapshot-note">
              Active records only, excluding archived people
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
      {!announcements.length && !events.length ? (
        <section className="bulletin" id="bulletins">
          <h2>Announcements and upcoming events</h2>
          <p>No records yet</p>
        </section>
      ) : (
        <div
          className="bulletin grid lg:grid-cols-2 gap-8 lg:gap-16"
          id="bulletins"
        >
          <section id="announcements">
            <h2>
              Announcements{" "}
              {announcements.length > 0 && (
                <span title="Published posts only">{announcements.length}</span>
              )}
            </h2>
            {!announcements.length && <p>No records yet</p>}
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
          <Events events={events} now={now} />
        </div>
      )}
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
    </>
  );
}
