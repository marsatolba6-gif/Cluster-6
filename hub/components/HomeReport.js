import Image from "next/image";
import "./photo-gallery.css";
import ArchiveChart from "./ArchiveChart";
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
    "New people",
    "By roster start date",
    "Counts On roster since dates during the selected year, excluding the first import once a baseline is set. Older records use their Manila creation date when no roster date is set.",
  ],
  [
    "Moved up",
    "Distinct people promoted",
    "Each person with an upward move during the selected year counts once, even if later archived. First assignments are excluded.",
  ],
];
function QuarterRows({ quarters, year }) {
  return (
    <div className="growth-quarters" id="seasons" data-home-nav="Seasons">
      <h3>Quarterly figures</h3>
      <ol>
        {quarters.map(({ q, current, future, hasRecords, counts }) => {
          const empty = !hasRecords && !current;
          const [newPeople, moves] = counts;
          return (
            <li className={empty ? "growth-quarter-empty" : undefined} key={q}>
              <Link
                className="growth-quarter-row"
                href={"/seasons/q" + q + "?year=" + year}
              >
                <span className="growth-quarter-numeral">Q{q}</span>
                <span className="growth-quarter-content">
                  {empty ? (
                    <span className="fine">
                      {future ? "Not started" : "No records yet"}
                    </span>
                  ) : (
                    <>
                      <span>New people {newPeople ?? 0}</span>
                      {" · "}
                      <span>
                        {moves ? "Level moves " + moves : "No level moves yet"}
                      </span>
                      {current && (
                        <>
                          {" · "}
                          <span className="fine">In progress</span>
                        </>
                      )}
                    </>
                  )}
                </span>
                <span className="growth-quarter-arrow" aria-hidden="true">
                  →
                </span>
              </Link>
            </li>
          );
        })}
      </ol>
      <p className="fine">
        Level moves count upward and downward changes. New people excludes the
        starting roster.
      </p>
    </div>
  );
}

function Promotions({ index, moves, names, year }) {
  return (
    <section
      className="story"
      id="promotions"
      aria-label="Promotions"
      data-home-nav={moves.length ? "Promotions" : undefined}
    >
      <span id="milestones" className="legacy-anchor" />
      <Heading index={index} label="Leadership growth">
        Promotions
      </Heading>
      {moves.length ? (
        <ul className="promotion-rows">
          {moves.map((move, i) => (
            <li key={move.person_id + ":" + move.changed_at + ":" + i}>
              {names && (
                <strong>
                  {names.get(move.person_id) ?? "Name unavailable"}
                </strong>
              )}
              <span>
                {move.from_level} <span aria-hidden="true">→</span>
                <span className="sr-only">to</span> {move.to_level}
              </span>
              <time dateTime={move.date}>
                {date(move.date, { month: "short" })}
              </time>
            </li>
          ))}
        </ul>
      ) : (
        <p className="fine">
          Promotions appear here when someone moves up a level.
        </p>
      )}
      <Link
        className="accent promotion-link"
        href={"/data?tab=changes&year=" + year}
      >
        See all changes →
      </Link>
    </section>
  );
}

export default function HomeReport({
  data: r,
  levels,
  counts,
  recent,
  photos,
  promotionNames,
}) {
  const ladder = !!(r.total || r.baseline || r.ladderGoals || r.growth.summary);
  const visible = [
    ladder && "ladder",
    "annual",
    "promotions",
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
                {label}
                <Hint label={label}>{hint}</Hint>
              </h3>
              <strong>
                <Figure value={r.annual[i]} emptyLabel="No records yet" />
              </strong>
              <p>{caption}</p>
            </article>
          ))}
        </div>
        <QuarterRows quarters={r.seasons} year={r.year} />
      </section>
      <Promotions
        index={index("promotions")}
        moves={r.promotions}
        names={promotionNames}
        year={r.year}
      />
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
    </>
  );
}
