import GrowthLadder from "./GrowthLadder";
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
  return (
    <div>
      <div className="label">{label}</div>
      <a href={item.link} className="accent">
        {item.title} ↗
      </a>
    </div>
  );
}
export default function HomeReport({ data: r, levels }) {
  const values = r.annual;
  const hasYear = values.some((v) => v !== null);
  const e = r.next;
  const currentQuarter = r.seasons.find((s) => s.current).q;
  return (
    <>
      {r.counts.some((v) => v !== null) ? (
        <section className="story" id="ladder">
          <Heading
            label="Growth ladder"
            copy="Each step shows active people assigned to that level."
            href="/data"
          >
            Where we stand.
          </Heading>
          <GrowthLadder counts={r.counts} levels={levels}>
            People on record, not a measure of discipleship outcomes. Unassigned
            levels are excluded. Bars scale to the largest group.
          </GrowthLadder>
        </section>
      ) : (
        r.total && (
          <p className="story empty" id="ladder">
            Growth ladder · Not yet reported
          </p>
        )
      )}
      {hasYear && (
        <section className="story">
          <Heading
            label={"The year in numbers / " + r.year}
            copy={"January 1 through " + date(r.today) + ", Manila time."}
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
          {values.includes(null) && <p className="fine">— Not yet reported</p>}
        </section>
      )}
      {e && (
        <section className="story">
          <Heading
            label="Standout moment"
            copy="The next scheduled gathering on the cluster calendar."
          >
            Our next <em>gathering.</em>
          </Heading>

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
        </section>
      )}
      <section className="story" id="seasons" aria-label="Seasons">
        {r.seasons.some((s) => s.counts.some(Boolean)) ? (
          <>
            <Heading
              label={"Seasons / " + r.year}
              copy="Each quarter covers its listed months. The current quarter runs through today in Manila."
            >
              Quarter by quarter.
            </Heading>

            <div className="seasons">
              {r.seasons.map(({ q, current, counts }, i) => (
                <Link key={q} href={"/seasons/q" + q}>
                  <h3>
                    Q{q}{" "}
                    {current && <span className="accent">In progress</span>}
                  </h3>
                  <p>{quarters[i]}</p>
                  {counts.some(Boolean) && (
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
                  )}
                  <span className="accent">Explore →</span>
                </Link>
              ))}
            </div>
            <p className="fine">
              New people and materials count records added, including people
              later archived. Moves count upward changes between assigned
              levels, including repeat moves. Lesson dates don’t confirm
              attendance or delivery.{" "}
              {r.seasons.some((s) => s.counts.includes(null)) &&
                "A dash or a quarter without figures means “Not yet reported”."}
            </p>
          </>
        ) : (
          <p className="empty">
            Seasons ·{" "}
            <Link className="accent" href={"/seasons/q" + currentQuarter}>
              Q{currentQuarter} · In progress
            </Link>{" "}
            — Not yet reported
          </p>
        )}
      </section>
      {r.moments.length > 0 && (
        <section className="story">
          <Heading
            label={"Milestones / " + r.year}
            copy="Past events and recorded promotions, grouped by day since January 1."
          >
            Dates to <em>remember.</em>
          </Heading>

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
        </section>
      )}
      <Shortcuts />
      {(r.lesson || r.material) && (
        <section className="story">
          <Heading
            label="From the library"
            copy="Recent additions to the library."
          >
            Carry it forward.
          </Heading>
          <div className="latest">
            <Latest item={r.lesson} label="Latest lesson" />
            <Latest item={r.material} label="Latest material" />
          </div>
        </section>
      )}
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
