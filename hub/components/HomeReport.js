import ArchiveChart from "./ArchiveChart";
import { Milestones, SeasonComparison } from "./ArchiveStories";
import { quarterMetrics, quarterMetricHints } from "../lib/report.mjs";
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
                      <Figure
                        value={counts[j]}
                        emptyLabel="No records yet"
                        showEmptyLabel
                      />
                    </dd>
                  </div>
                ))}
              </dl>
              <Link href={href} className="accent" aria-label={"Explore Q" + q}>
                Explore →
              </Link>
            </article>
          );
        })}
      </div>
      <p className="fine">
        People are counted by roster start date, including people later
        archived. Materials are counted by date added, moves include repeat
        promotions, and gatherings count when marked held.
      </p>
      <SeasonComparison comparison={report.comparison} />
    </section>
  );
}

function GrowthNotes({ notes, year, liveYear }) {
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
        <dt>{liveYear ? "Records this year" : "Records in " + year}</dt>
        <dd>{notes.joins ?? "No records yet"}</dd>
        <dd className="fine">
          Roster entries by start date, including people later archived. Each
          person counts once.
        </dd>
      </div>
    </dl>
  );
}

function Standout({ record, event, now }) {
  if (!record && !event)
    return (
      <section className="story" id="standout" aria-label="Standout moment">
        <p className="empty">Up next · No upcoming gathering scheduled.</p>
      </section>
    );
  return (
    <section className="story" id="standout" aria-label="Standout moment">
      <Heading label={record ? "Standout moment" : "Up next"}>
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
            Explore →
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
  const compactYear = r.annual.filter((value) => value == null).length >= 4;
  return (
    <>
      <section className="story" id="ladder">
        <Heading
          label="Growth ladder"
          copy="The ladder shows where people are serving across five leadership levels."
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
        <div className="growth-over-time" id="growth-over-time">
          <ArchiveChart key={r.year} points={r.growth} year={r.year} />
          <GrowthNotes
            notes={r.growthNotes}
            year={r.year}
            liveYear={r.liveYear}
          />
        </div>
      </section>
      <section className="story" id="year-in-numbers">
        <Heading
          label={"The year in numbers / " + r.year}
          copy="Here’s what the cluster put on record this year."
        >
          What changed this year?
        </Heading>
        <p className="fine year-window">
          January 1 through {date(r.windowEnd)}, Manila time.
        </p>
        <div
          className={"year-grid" + (compactYear ? " compact" : "")}
          role={compactYear ? "region" : undefined}
          aria-label={compactYear ? "Year metrics" : undefined}
          tabIndex={compactYear ? 0 : undefined}
        >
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
                <Figure
                  value={r.annual[i]}
                  emptyLabel="No records yet"
                  showEmptyLabel
                />
              </strong>
              <p>{caption}</p>
            </article>
          ))}
        </div>
      </section>
      <Standout record={r.standout} event={r.next} now={now} />
      <Seasons report={r} />
      <Milestones records={r.milestones} year={r.year} />
      <Shortcuts counts={counts} />
      {(r.lesson || r.material) && (
        <section className="story" id="from-the-library">
          <Heading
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
          {["Dashboard", "Materials", "Lessons", "Photos", "Data"].map(
            (name, i) => (
              <Link key={name} href={i ? "/" + name.toLowerCase() : "/"}>
                {name === "Data" ? "Full roster" : name}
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
