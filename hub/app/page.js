import Link from "next/link";
import { getAnnouncements, getEvents, getActiveRoles } from "../lib/content";
import { SectionHero, Stamp, date } from "../components/ui";
import { Shortcuts } from "../components/Navbar";
import Events from "../components/Events";
export default async function Home() {
  const [announcements, events, roles] = await Promise.all([
    getAnnouncements(),
    getEvents(),
    getActiveRoles(),
  ]);
  return (
    <>
      <div className="overview">
        <SectionHero>
          Leadership, <em>recorded.</em>
        </SectionHero>
        <section className="snapshot" aria-label="Active roster summary">
          <div className="flex justify-between items-center">
            <span className="label">Active roster</span>
            <span className="asof">{date(new Date())}</span>
          </div>
          <dl>
            {["People", "Leaders", "Disciples"].map((label, i) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>
                  {i === 0
                    ? roles.length
                    : roles.filter((p) => p.role === label.slice(0, -1)).length}
                </dd>
              </div>
            ))}
          </dl>
          <Link className="accent" href="/data">
            View roster <span aria-hidden="true">→</span>
          </Link>
        </section>
      </div>
      <div className="bulletin grid lg:grid-cols-2 gap-8 lg:gap-16">
        <section>
          <h2>
            Announcements <span>{announcements.length}</span>
          </h2>
          {!announcements.length && <p>No announcements yet.</p>}
          {[...announcements]
            .sort((a, b) => b.date.localeCompare(a.date))
            .map((a) => (
              <article className="record" key={a.id}>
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
        <Events events={events} />
      </div>
      <Shortcuts />
    </>
  );
}
