import Link from "next/link";
import { Figure, Hint, Rail } from "./ReportControls";
import { Shortcuts } from "./Navbar";
import { date } from "./ui";

function Heading({ label, children, copy, href }) {
  return (
    <div className="report-heading">
      <div className="label">{label}</div>
      <h2>{children}</h2>
      <p>{copy}</p>
      {href && (
        <Link className="accent" href={href} aria-label={"Explore " + label}>
          Explore →
        </Link>
      )}
    </div>
  );
}
const captions = [
  [
    "Total people on record",
    "Active records only",
    "Includes both roles and people awaiting a level. Archived records are excluded.",
  ],
  [
    "Leaders",
    "Current role only",
    "Counts active people with the Leader role, regardless of their level.",
  ],
  [
    "Disciples",
    "Current role only",
    "Counts active people with the Disciple role, regardless of their level.",
  ],
  [
    "Moved up this year",
    "Unique people",
    "Each person with an upward move since January counts once, even if later archived. First assignments are excluded.",
  ],
  [
    "Multiplying Leaders",
    "Current level only",
    "Active people at Multiplying, across both roles. This is a level count, not an outcome.",
  ],
];
const quarters = ["Jan – Mar", "Apr – Jun", "Jul – Sep", "Oct – Dec"];
function Latest({ label, item }) {
  return (
    <div>
      <div className="label">{label}</div>
      {item ? (
        <a href={item.link} className="accent">
          {item.title} ↗
        </a>
      ) : (
        <p>Not yet reported</p>
      )}
    </div>
  );
}
export default function HomeReport({ data: r, levels }) {
  const max = Math.max(1, ...r.counts);
  const values = [r.total, ...r.roles, r.movers, r.counts[4]];
  const e = r.next;
  return (
    <>
      <section className="story" id="ladder">
        <Heading
          label="Growth ladder"
          copy="Each step shows active people assigned to that level."
          href="/data"
        >
          Where we <em>stand.</em>
        </Heading>
        <figure>
          <ol className="ladder">
            {levels.map((level, i) => (
              <li
                key={level}
                style={{
                  "--step": i,
                  "--tone": "var(--level-" + (i + 1) + ")",
                }}
              >
                <span className="label">{level}</span>
                <strong>
                  <Figure value={r.counts[i]} />
                </strong>
                <span className="track" aria-hidden="true">
                  {r.counts[i] > 0 && (
                    <span style={{ width: (r.counts[i] / max) * 100 + "%" }} />
                  )}
                </span>
              </li>
            ))}
          </ol>
          <figcaption>
            People on record, not a measure of discipleship outcomes. Unassigned
            levels are excluded. Bars scale to the largest group.
          </figcaption>
        </figure>
      </section>
      <section className="story">
        <Heading
          label={"The year in numbers / " + r.year}
          copy={
            "Current roster as of " +
            date(r.today) +
            ". Moves cover January 1 through today, Manila time."
          }
          href="/data"
        >
          A closer <em>look.</em>
        </Heading>
        <div className="year-grid">
          {captions.map(([label, caption, hint], i) => (
            <article key={label}>
              <h3>
                {label}
                <Hint label={label}>{hint}</Hint>
              </h3>
              <strong>
                <Figure value={values[i]} />
              </strong>
              <p>{caption}</p>
            </article>
          ))}
        </div>
      </section>
      <section className="story">
        <Heading
          label="Standout moment"
          copy="The next scheduled gathering on the cluster calendar."
        >
          Our next <em>gathering.</em>
        </Heading>
        {e ? (
          <article className="moment">
            <div>
              <strong>{date(e.start, { day: "2-digit" })}</strong>
              <p>
                {date(e.start, { month: "long", year: "numeric" })} · Calendar
                day
              </p>
            </div>
            <div>
              <h3>{e.title}</h3>
              <p>{e.description || e.location}</p>
              <small>
                {date(e.start, { hour: "numeric", minute: "2-digit" })} PHT ·{" "}
                {e.location}
              </small>
            </div>
            <a href={"#event-" + e.id} className="accent">
              Explore →
            </a>
          </article>
        ) : (
          <p className="empty">
            No upcoming date has been posted. Check back soon.
          </p>
        )}
      </section>
      <section className="story" id="seasons">
        <Heading
          label={"Seasons / " + r.year}
          copy="Each quarter covers its listed months. The current quarter runs through today in Manila."
        >
          Quarter by <em>quarter.</em>
        </Heading>
        <div className="seasons">
          {r.seasons.map(({ q, current, counts }, i) => (
            <Link key={q} href={"/seasons/q" + q}>
              <h3>
                Q{q} {current && <span className="accent">In progress</span>}
              </h3>
              <p>{quarters[i]}</p>
              <dl>
                {[
                  "New people",
                  "Level moves",
                  "Lessons dated",
                  "Materials added",
                ].map((name, i) => (
                  <div key={name}>
                    <dt>{name}</dt>
                    <dd>
                      <Figure value={counts[i]} />
                    </dd>
                  </div>
                ))}
              </dl>
              <span className="accent">Explore →</span>
            </Link>
          ))}
        </div>
        <p className="fine">
          New people and materials count records added, including people later
          archived. Moves count upward changes between assigned levels,
          including repeat moves. Lesson dates don’t confirm attendance or
          delivery.
        </p>
      </section>
      <section className="story">
        <Heading
          label={"Milestones / " + r.year}
          copy="Past events and recorded promotions, grouped by day since January 1."
        >
          Dates to <em>remember.</em>
        </Heading>
        {r.moments.length ? (
          <Rail>
            {r.moments.map((m) => (
              <article key={m.date + m.title}>
                <time dateTime={m.date}>{date(m.date)}</time>
                <h3>{m.title}</h3>
                <strong>
                  <Figure value={m.count} />
                </strong>
                <p>{m.metric}</p>
                <details>
                  <summary>The story</summary>
                  <p>{m.story}</p>
                </details>
              </article>
            ))}
          </Rail>
        ) : (
          <p className="empty">
            This year’s gatherings and promotions will appear here as they’re
            recorded.
          </p>
        )}
      </section>
      <Shortcuts />
      <section className="story">
        <Heading
          label="From the library"
          copy="The latest dated lesson and the most recently added resource."
        >
          Carry it <em>forward.</em>
        </Heading>
        <div className="latest">
          <Latest item={r.lesson} label="Latest lesson" />
          <Latest item={r.material} label="Latest material" />
        </div>
      </section>
      <footer>
        <nav aria-label="Footer">
          {["Dashboard", "Materials", "Lessons", "Photos", "Data"].map(
            (name, i) => (
              <Link key={name} href={i ? "/" + name.toLowerCase() : "/"}>
                {name}
              </Link>
            ),
          )}
        </nav>
        <a className="accent" href="#main">
          Back to top ↑
        </a>
      </footer>
    </>
  );
}
