import { calendarLink } from "../lib/calendar.mjs";
import { requiresPassword } from "../lib/access";
import { AnnualLadder } from "./GrowthLadder";
import Link from "next/link";
import { Figure, Hint } from "./ReportControls";
import { Shortcuts } from "./Navbar";
import { date } from "./ui";

function Heading({ label, children, copy, href }) {
  return (
    <div className="report-heading">
      <div className="label">{label}</div>
      <h2>{children}</h2>
      {copy && <p>{copy}</p>}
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
    "New people this year",
    "Roster entries added",
    "Counts each record created this year, including people later archived. The date added may differ from the date someone joined.",
  ],
  [
    "Moved up this year",
    "Distinct people promoted",
    "Each person with an upward move since January counts once, even if later archived. First assignments are excluded.",
  ],
  [
    "Lessons held",
    "By lesson date · delivery unverified",
    "Counts dated lessons through today. A date alone does not confirm that a session took place or who attended.",
  ],
  [
    "Materials added",
    "Resources added to the library",
    "Counts materials created this year, regardless of downloads or revisions.",
  ],
  [
    "Events held",
    "Past dates · attendance unverified",
    "Counts events starting this year whose end time has passed. When no end is recorded, the scheduled start is used. Cancellations and attendance are not tracked.",
  ],
];
const quarters = ["Jan – Mar", "Apr – Jun", "Jul – Sep", "Oct – Dec"];
function Latest({ label, item }) {
  if (!item) return null;
  const when = item.lesson_date || item.created_at;
  return (
    <div>
      <div className="label">{label}</div>
      <a href={item.link} className="accent">
        {item.title} ↗
      </a>
      <small>
        {item.lesson_date ? "Lesson date" : "Added"} · {date(when)}
      </small>
    </div>
  );
}

function Seasons({ report }) {
  const any = report.seasons.some((s) => s.counts.some(Boolean));
  return (
    <section className="story" id="seasons" aria-label="Seasons">
      <Heading
        label={"Seasons / " + report.year}
        copy="The current quarter runs through today in Manila."
      >
        A year in four quarters
      </Heading>
      <div className="quarters">
        {report.seasons.map(({ q, current, counts }, i) => {
          const hasData = counts.some(Boolean);
          return (
            <Link
              key={q}
              href={"/seasons/q" + q}
              className={
                (current ? "current " : "") + (hasData ? "reported" : "quiet")
              }
            >
              <h3>
                Q{q} · {quarters[i].replace("–", "to")}
                {!hasData && " — No records yet"}
              </h3>
              {current && <span className="accent">In progress</span>}
              {hasData && (
                <dl>
                  {[
                    "New people",
                    "Level moves",
                    "Lessons dated",
                    "Materials added",
                  ].map((name, j) => (
                    <div key={name}>
                      <dt>{name}</dt>
                      <dd>
                        <Figure value={counts[j]} />
                      </dd>
                    </div>
                  ))}
                </dl>
              )}
              {hasData && <span className="accent">Explore →</span>}
            </Link>
          );
        })}
      </div>
      {any && (
        <p className="fine">
          People and materials count records added, including people later
          archived. Moves include repeat promotions. Lesson dates don’t confirm
          attendance or delivery.
          {report.seasons.some(
            (s) => s.counts.some(Boolean) && s.counts.includes(null),
          ) && " A dash means “Not yet reported”."}
        </p>
      )}
    </section>
  );
}

function Timeline({ months, year }) {
  if (!months.length)
    return <p className="story empty">Milestones · No records yet</p>;
  return (
    <section className="story">
      <Heading
        label={"Milestones / " + year}
        copy="Past events and recorded promotions since January 1."
      >
        Moments along the way
      </Heading>
      {months.map(([month, items]) => (
        <div key={month} className="month">
          <h3>{date(items[0].date, { month: "long" })}</h3>
          <ol>
            {items.map((m) => (
              <li key={m.key}>
                <time dateTime={m.date}>
                  {date(m.date, { day: "2-digit", month: "short" })}
                </time>
                <div>
                  <span className="label">{m.type}</span>
                  <h4>{m.title}</h4>
                  <details>
                    <summary>
                      The story<span className="sr-only"> · {m.title}</span>
                    </summary>
                    <p>{m.story}</p>
                  </details>
                </div>
              </li>
            ))}
          </ol>
        </div>
      ))}
    </section>
  );
}

export default function HomeReport({ data: r, levels, counts, now }) {
  const e = r.next;
  const hasYear = r.annual.some((n) => n !== null);
  return (
    <>
      <section className="story" id="ladder">
        <Heading
          label="Growth ladder"
          copy={r.total ? "Active people at each assigned level." : null}
          href="/data"
        >
          How leadership grows
        </Heading>
        <AnnualLadder
          levels={levels}
          counts={r.counts}
          total={r.total}
          arrivals={r.arrivals}
        />
      </section>
      <section className="story">
        <Heading
          label={"The year in numbers / " + r.year}
          copy={"January 1 through " + date(r.today) + ", Manila time."}
        >
          What changed this year?
        </Heading>
        <div className={"year-grid" + (hasYear ? "" : " compact")}>
          {captions.map(([label, caption, hint], i) => (
            <article key={label}>
              <h3>
                {label}
                <Hint label={label}>{hint}</Hint>
              </h3>
              <strong>
                <Figure value={r.annual[i]} />
              </strong>
              {hasYear && <p>{caption}</p>}
            </article>
          ))}
        </div>
        {r.annual.includes(null) && <p className="fine">— Not yet reported</p>}
      </section>
      {e ? (
        <section className="story">
          <Heading label="Standout moment" copy="The next scheduled gathering.">
            Mark the date.
          </Heading>
          <article className="moment">
            <div>
              <strong>{date(e.start, { day: "2-digit" })}</strong>
              <small>{date(e.start, { month: "long", year: "numeric" })}</small>
            </div>
            <div>
              <h3>{e.title}</h3>
              <p>
                {date(e.start, { hour: "numeric", minute: "2-digit" })} PHT ·{" "}
                {e.location || "Location pending"}
              </p>
            </div>
            <a
              className="accent"
              download={"cluster-6-" + e.date + ".ics"}
              href={calendarLink(e, now)}
            >
              Add to calendar ↓
            </a>
          </article>
        </section>
      ) : (
        <p className="story empty">
          Standout moment · No upcoming gathering scheduled.
        </p>
      )}
      <Seasons report={r} />
      <Timeline months={r.months} year={r.year} />
      <Shortcuts counts={counts} />
      {(r.lesson || r.material) && (
        <section className="story">
          <Heading
            label="From the library"
            copy="Recent additions to the library."
          >
            Take it with you.
          </Heading>
          <div className="latest">
            <Latest item={r.lesson} label="Latest lesson" />
            <Latest item={r.material} label="Latest material" />
          </div>
        </section>
      )}
      <footer className="hub-end">
        <div>
          <small>Data as of {date(now)}, Manila time</small>
          {requiresPassword() && <small>Visible to cluster leaders only</small>}
        </div>
        <nav aria-label="Footer">
          {["Dashboard", "Materials", "Lessons", "Photos", "Data"].map(
            (name, i) => (
              <Link key={name} href={i ? "/" + name.toLowerCase() : "/"}>
                {name}
              </Link>
            ),
          )}
        </nav>
        <Link className="admin-entry" prefetch={false} href="/admin/login">
          Admin sign in
        </Link>
        <a className="accent" href="#main">
          Back to top ↑
        </a>
      </footer>
    </>
  );
}
