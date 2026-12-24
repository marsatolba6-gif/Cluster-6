import Image from "next/image";
import "./photo-gallery.css";
import ArchiveChart from "./ArchiveChart";
import { Milestones, SeasonComparison } from "./ArchiveStories";
import { quarterMetrics, quarterMetricHints } from "../lib/report.mjs";
import { calendarLink } from "../lib/calendar.mjs";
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
    "Counts On roster since dates during the selected year, excluding the first import once a baseline is set. Older records use their Manila creation date when no roster date is set.",
  ],
  [
    "Moved up this year",
    "Distinct people promoted",
    "Each person with an upward move during the selected year counts once, even if later archived. First assignments are excluded.",
  ],
  [
    "Gatherings held",
    "Gatherings marked held",
    "Counts gatherings marked held in the selected year. Attendance is recorded separately.",
  ],
];
const quarters = ["Jan – Mar", "Apr – Jun", "Jul – Sep", "Oct – Dec"];
function Seasons({ report, quartersOnFile, index }) {
  return (
    <section className="story" id="seasons" aria-label="Seasons">
      <Heading
        index={index}
        label={"Seasons / " + report.year}
        copy="Each quarter holds its own part of the cluster’s record."
      >
        A year in four quarters
      </Heading>
      <div className="quarters">
        {quartersOnFile.map(({ q, current, counts }) => {
          const title = "Q" + q + " · " + quarters[q - 1].replace("–", "to");
          const href = "/seasons/q" + q + "?year=" + report.year;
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
        roster start date, including people later archived. Moves include repeat
        promotions. Gatherings count when marked held.
      </p>
      <SeasonComparison comparison={report.comparison} />
    </section>
  );
}

function Standout({ record, event, now, index }) {
  if (!record && !event) return null;
  if (event) record = null;
  return (
    <section className="story" id="standout" aria-label="Standout moment">
      <Heading index={index} label={record ? "Standout moment" : "Up next"}>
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
                (event.location || "Place pending") +
                " · Attendance unreported"}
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

export default function HomeReport({
  data: r,
  levels,
  counts,
  recent,
  photos,
  now,
}) {
  const ladder = !!(r.total || r.baseline || r.ladderGoals || r.growth.summary);
  const annual = r.annual.some((value) => value > 0);
  const standout = !!(r.standout || r.next);
  const seasons = r.seasons.filter(
    (quarter) => quarter.current || quarter.hasRecords,
  );
  const milestones =
    r.milestones.items.length > 0 || r.milestones.exceptions.length > 0;
  const visible = [
    ladder && "ladder",
    annual && "annual",
    standout && "standout",
    seasons.length > 0 && "seasons",
    milestones && "milestones",
    photos.length > 0 && "photos",
    "chapters",
    recent.length > 0 && "library",
  ].filter(Boolean);
  const index = (key) => String(visible.indexOf(key) + 2).padStart(2, "0");
  return (
    <>
      {ladder && (
        <section className="story" id="ladder">
          <Heading
            index={index("ladder")}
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
          <ArchiveChart key={r.year} growth={r.growth} baseline={r.baseline} />
        </section>
      )}
      {annual && (
        <section className="story" id="year-in-numbers">
          <Heading
            index={index("annual")}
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
        </section>
      )}
      {standout && (
        <Standout
          record={r.standout}
          event={r.next}
          now={now}
          index={index("standout")}
        />
      )}
      {seasons.length > 0 && (
        <Seasons report={r} quartersOnFile={seasons} index={index("seasons")} />
      )}
      {milestones && (
        <Milestones
          records={r.milestones}
          year={r.year}
          index={index("milestones")}
        />
      )}
      {photos.length > 0 && (
        <section className="story" id="gathering-photos">
          <Heading index={index("photos")} label="Photos">
            From the gatherings
          </Heading>
          <ul className="gathering-photo-strip">
            {photos.map((photo) => (
              <li key={photo.id}>
                <Link
                  href={"/photos#" + photo.albumAnchor}
                  aria-label={"Open album " + photo.album}
                >
                  <span className="photo-square">
                    <Image
                      src={photo.thumb}
                      fill
                      sizes="(min-width: 640px) 25vw, 45vw"
                      unoptimized
                      loading="lazy"
                      alt={photo.alt}
                    />
                  </span>
                </Link>
                {photo.caption && <p className="fine">{photo.caption}</p>}
              </li>
            ))}
          </ul>
          <Link className="accent photo-strip-link" href="/photos">
            See all photos →
          </Link>
        </section>
      )}
      <Shortcuts counts={counts} index={index("chapters")} />
      {recent.length > 0 && (
        <section className="story" id="from-the-library">
          <Heading index={index("library")} label="Library">
            Recently added
          </Heading>
          <ul className="latest">
            {recent.map((item) => (
              <li key={item.id}>
                <Link href={item.href} className="accent">
                  {item.title} <span aria-hidden="true">↗</span>
                </Link>
                {item.series && (
                  <span className="recent-series">{item.series}</span>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
      {(!annual || !milestones || !standout || seasons.length < 4) && (
        <div className="story">
          {!seasons.length && <span id="seasons" />}
          {!milestones && <span id="milestones" />}
          <p className="fine">
            Milestones, quarterly figures and gatherings appear here as the year
            fills in.
          </p>
        </div>
      )}
    </>
  );
}
