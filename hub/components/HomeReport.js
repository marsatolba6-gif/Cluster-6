import ArchiveChart from "./ArchiveChart";
import { Milestones, SeasonComparison } from "./ArchiveStories";
import { quarterMetrics, quarterMetricHints } from "../lib/report.mjs";
import { calendarLink } from "../lib/calendar.mjs";
import { requiresPassword } from "../lib/access";
import { AnnualLadder } from "./GrowthLadder";
import Link from "next/link";
import { Figure, Hint } from "./ReportControls";
import { Shortcuts } from "./Navbar";
import { EditorialLabel, date } from "./ui";

function Heading({ index, label, children, copy, href }) {
  return (
    <div className="report-heading">
      <EditorialLabel index={index}>{label}</EditorialLabel>
      <h2>{children}</h2>
      {copy && <p>{copy}</p>}
      {href && (
        <Link className="accent" href={href} aria-label={"Explore " + label}>
          Explore{" "}
          <span className="row-arrow" aria-hidden="true">
            →
          </span>
        </Link>
      )}
    </div>
  );
}
const captions = [
  [
    "New people this year",
    "By roster start date",
    "Counts On roster since dates during the selected year, including people later archived. Older records use their Manila creation date when no roster date is set.",
  ],
  [
    "Moved up this year",
    "Distinct people promoted",
    "Each person with an upward move during the selected year counts once, even if later archived. First assignments are excluded.",
  ],
  [
    "Lessons held",
    "By date · delivery unverified",
    "Counts dated lessons through the end of the reporting window. A date alone does not confirm that a session took place or who attended.",
  ],
  [
    "Materials added",
    "Added to the library",
    "Counts materials created during the selected year, regardless of downloads or revisions.",
  ],
  [
    "Events held",
    "Gatherings marked held",
    "Counts gatherings marked held in the selected year. Attendance is recorded separately.",
  ],
];
const quarters = ["Jan – Mar", "Apr – Jun", "Jul – Sep", "Oct – Dec"];
function Latest({ label, item }) {
  if (!item) return null;
  const when = item.lesson_date || item.created_at;
  return (
    <div>
      <div className="label">{label}</div>
      <Link href={item.recordHref} className="accent">
        {item.title} ↗
      </Link>
      <small>
        {item.lesson_date ? "Lesson date" : "Added"} · {date(when)}
      </small>
    </div>
  );
}

function Seasons({ report }) {
  return (
    <section className="story" id="seasons" aria-label="Seasons">
      <Heading
        index="07"
        label={"Seasons / " + report.year}
        copy="Each quarter holds its own part of the cluster’s record."
      >
        A year in four quarters
      </Heading>
      <div className="quarters">
        {report.seasons.map(({ q, current, counts }, i) => {
          const title = "Q" + q + " · " + quarters[i].replace("–", "to");
          const href = "/seasons/q" + q + "?year=" + report.year;
          if (!current && !counts.some((value) => value != null)) {
            return (
              <Link key={q} href={href} className="quarter-empty">
                {title} — No records yet
              </Link>
            );
          }
          return (
            <article
              key={q}
              className={"quarter-card" + (current ? " current" : "")}
            >
              <h3>{title}</h3>
              {current && <span className="accent">In progress</span>}
              <dl>
                {quarterMetrics.map((name, j) => (
                  <div key={name}>
                    <dt>
                      {name}
                      <Hint label={name + " in Q" + q} inline>
                        {quarterMetricHints[j]}
                      </Hint>
                    </dt>
                    <dd>
                      <Figure value={counts[j]} emptyLabel="No records yet" />
                    </dd>
                  </div>
                ))}
              </dl>
              <Link href={href} className="accent" aria-label={"Explore Q" + q}>
                Explore{" "}
                <span className="row-arrow" aria-hidden="true">
                  →
                </span>
              </Link>
            </article>
          );
        })}
      </div>
      <p className="fine">
        Figures appear as quarter records are added. People are counted by
        roster start date, including people later archived. Materials are
        counted by date added, moves include repeat promotions, and gatherings
        count when marked held.
      </p>
      <SeasonComparison comparison={report.comparison} />
    </section>
  );
}

function GrowthNotes({ notes, year }) {
  return (
    <dl className="growth-notes">
      <div>
        <dt>Latest roster change</dt>
        <dd>
          {notes.latestRosterChange ? (
            <time dateTime={notes.latestRosterChange}>
              {date(notes.latestRosterChange)}
            </time>
          ) : (
            "No records yet"
          )}
        </dd>
        <dd className="fine">
          Most recent roster start or effective level change in {year}, Manila
          time.
        </dd>
      </div>
      <div>
        <dt>Earliest roster start</dt>
        <dd>
          {notes.earliestRosterStart ? (
            <time dateTime={notes.earliestRosterStart}>
              {date(notes.earliestRosterStart)}
            </time>
          ) : (
            "No records yet"
          )}
        </dd>
        <dd className="fine">
          First recorded roster start in {year}, Manila time.
        </dd>
      </div>
    </dl>
  );
}

function Standout({ record, event, now }) {
  if (!record && !event)
    return (
      <section className="story" id="standout" aria-label="Standout moment">
        <Heading index="06" label="Up next">
          The next time we meet
        </Heading>
        <div className="moment moment-empty">
          <strong className="unreported" aria-hidden="true">
            00
          </strong>
          <p className="empty">
            The next gathering will appear here once scheduled.
          </p>
        </div>
      </section>
    );
  return (
    <section className="story" id="standout" aria-label="Standout moment">
      <Heading index="06" label={record ? "Standout moment" : "Up next"}>
        {record ? "A closer look at the record" : "Mark the date."}
      </Heading>
      <div className="moment">
        <div>
          <strong>
            {record ? record.value : date(event.start, { day: "2-digit" })}
          </strong>
          <small>
            {record
              ? record.unit
              : date(event.start, { month: "long", year: "numeric" })}
          </small>
        </div>
        <div>
          <h3>{record ? record.title : event.title}</h3>
          <p>
            {record
              ? (record.date ? date(record.date) + " · " : "") +
                record.copy +
                (record.through
                  ? " Year to " + date(record.through) + ", Manila time."
                  : "")
              : date(event.start, { hour: "numeric", minute: "2-digit" }) +
                " PHT · " +
                (event.location || "Location pending")}
          </p>
        </div>
        {record ? (
          <Link
            className="accent"
            href={record.href}
            aria-label={"Explore " + record.title}
          >
            Explore{" "}
            <span className="row-arrow" aria-hidden="true">
              →
            </span>
          </Link>
        ) : (
          <a
            className="accent"
            download={"cluster-6-" + event.date + ".ics"}
            href={calendarLink(event, now)}
          >
            Add to calendar ↓
          </a>
        )}
      </div>
    </section>
  );
}

export default function HomeReport({ data: r, levels, counts, now }) {
  return (
    <>
      <section className="story" id="ladder">
        <Heading
          index="03"
          label="Growth ladder"
          copy="The ladder shows where people are serving across five leadership levels."
          href="/data"
        >
          How leadership grows
        </Heading>
        <AnnualLadder
          levels={levels}
          counts={r.ladderGoals?.counts ?? r.counts}
          total={r.ladderGoals ? r.ladderGoals.total : r.total}
          goals={r.ladderGoals}
          arrivals={r.arrivals}
        />
        <div className="growth-over-time" id="growth-over-time">
          <ArchiveChart key={r.year} points={r.growth} year={r.year} />
          <GrowthNotes notes={r.growthNotes} year={r.year} />
        </div>
      </section>
      <section className="story" id="year-in-numbers">
        <Heading
          index="05"
          label={"The year in numbers / " + r.year}
          copy="Here’s what the cluster put on record this year."
        >
          What changed this year?
        </Heading>
        <p className="fine year-window">
          January 1 through {date(r.windowEnd)}, Manila time.
        </p>
        <div className="year-grid">
          {captions.map(([label, caption, hint], i) => (
            <article key={label}>
              <h3>
                {r.liveYear
                  ? label
                  : label.replace("this year", "in " + r.year)}
                <Hint
                  label={
                    r.liveYear
                      ? label
                      : label.replace("this year", "in " + r.year)
                  }
                >
                  {hint}
                </Hint>
              </h3>
              <strong>
                <Figure value={r.annual[i]} emptyLabel="No records yet" />
              </strong>
              <p>{caption}</p>
            </article>
          ))}
        </div>
        {r.annual.includes(null) && (
          <p className="fine year-ghost-note">
            Figures appear here as records are added for the selected year.
          </p>
        )}
      </section>
      <Standout record={r.standout} event={r.next} now={now} />
      <Seasons report={r} />
      <Milestones records={r.milestones} year={r.year} />
      <Shortcuts counts={counts} />
      {(r.lesson || r.material) && (
        <section className="story" id="from-the-library">
          <Heading
            index="10"
            label="From the library"
            copy="Recent additions to the library."
          >
            Carry the work forward.
          </Heading>
          <div className="latest">
            <Latest item={r.lesson} label="Latest lesson" />
            <Latest item={r.material} label="Latest material" />
          </div>
        </section>
      )}
      <footer className="hub-end" id="site-footer">
        <div>
          <small>Data as of {date(now)}, Manila time</small>
          {requiresPassword() && <small>Visible to cluster leaders only</small>}
        </div>
        <nav aria-label="Footer">
          {["Dashboard", "Library", "Photos", "Data"].map((name, i) => (
            <Link key={name} href={i ? "/" + name.toLowerCase() : "/"}>
              {name === "Data" ? "Full roster" : name}
            </Link>
          ))}
          <Link href="/about">About this site</Link>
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
