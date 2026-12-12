import { getAnnouncements, getEvents } from "../lib/content";
import { SectionHero, Stamp } from "../components/ui";
import { Shortcuts } from "../components/Navbar";
import Events from "../components/Events";
export default async function Home() {
  const [announcements, events] = await Promise.all([
    getAnnouncements(),
    getEvents(),
  ]);
  return (
    <>
      <SectionHero>
        Leadership, <em>recorded.</em>
      </SectionHero>
      <div className="grid lg:grid-cols-2 gap-14 lg:gap-20">
        <section>
          <h2>Announcements</h2>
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
