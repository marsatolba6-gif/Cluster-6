import ArchiveChart from "./ArchiveChart";
import { Milestones, SeasonComparison } from "./ArchiveStories";
import { quarterMetrics } from "../lib/report.mjs";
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
    "Counts each record created during the selected year, including people later archived. The date added may differ from the date someone joined.",
  ],
  [
    "Moved up this year",
    "Distinct people promoted",
    "Each person with an upward move during the selected year counts once, even if later archived. First assignments are excluded.",
  ],
  [
    "Lessons held",
    "By lesson date · delivery unverified",
    "Counts dated lessons through the end of the reporting window. A date alone does not confirm that a session took place or who attended.",
  ],
  [
    "Materials added",
    "Resources added to the library",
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
        copy={
          report.liveYear
            ? "The current quarter runs through today in Manila."
            : "Four quarters in the selected archive year, using Manila dates."
        }
      >
        A year in four quarters
      </Heading>
      <div className="quarters">
        {report.seasons.map(({ q, current, counts }, i) => (
          <Link
            key={q}
            href={"/seasons/q" + q + "?year=" + report.year}
            className={current ? "current" : undefined}
          >
            <h3>
              Q{q} · {quarters[i].replace("–", "to")}
            </h3>
            {current && <span className="accent">In progress</span>}
            <dl>
              {quarterMetrics.map((name, j) => (
                <div key={name}>
                  <dt>{name}</dt>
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
            <span className="accent">Explore →</span>
          </Link>
        ))}
      </div>
      <p className="fine">
        People and materials count records added, including people later
        archived. Moves include repeat promotions. Lessons are counted by date.
        Gatherings count when marked held.
      </p>
      <SeasonComparison comparison={report.comparison} />
    </section>
  );
}

export default function HomeReport({ data: r, levels, counts, now }) {
  const e = r.liveYear ? r.next : null;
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
        <div className="growth-over-time" id="growth-over-time">
          <ArchiveChart points={r.growth} year={r.year} />
        </div>
      </section>
      <section className="story" id="year-in-numbers">
        <Heading
          label={"The year in numbers / " + r.year}
          copy={"January 1 through " + date(r.windowEnd) + ", Manila time."}
        >
          What changed this year?
        </Heading>
        <div className={"year-grid" + (hasYear ? "" : " compact")}>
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
              {r.annual[i] !== null && <p>{caption}</p>}
            </article>
          ))}
        </div>
      </section>
      {r.liveYear && (
        <section className="story" id="standout" aria-label="Standout moment">
          {e ? (
            <>
              <Heading
                label="Standout moment"
                copy="The next scheduled gathering."
              >
                Mark the date.
              </Heading>
              <div className="moment">
                <div>
                  <strong>{date(e.start, { day: "2-digit" })}</strong>
                  <small>
                    {date(e.start, { month: "long", year: "numeric" })}
                  </small>
                </div>
                <div>
                  <h3>{e.title}</h3>
                  <p>
                    {date(e.start, { hour: "numeric", minute: "2-digit" })} PHT
                    · {e.location || "Location pending"}
                  </p>
                </div>
                <a
                  className="accent"
                  download={"cluster-6-" + e.date + ".ics"}
                  href={calendarLink(e, now)}
                >
                  Add to calendar ↓
                </a>
              </div>
            </>
          ) : (
            <p className="empty">
              Standout moment · No upcoming gathering scheduled.
            </p>
          )}
        </section>
      )}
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
