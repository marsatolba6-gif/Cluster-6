import Form from "next/form";
import { EditorialLabel, date } from "./ui";
import MilestoneRail from "./MilestoneRail";
import { quarterMetrics } from "../lib/report.mjs";

export function YearSwitcher({ years, year, path = "/", tab }) {
  if (years.length < 2) return null;
  return (
    <Form className="archive-years" action={path}>
      {tab && <input type="hidden" name="tab" value={tab} />}
      <label htmlFor="archive-year">Archive year</label>
      <select id="archive-year" name="year" defaultValue={year}>
        {years.map((value) => (
          <option value={value} key={value}>
            {value}
          </option>
        ))}
      </select>
      <button type="submit" className="accent">
        View year →
      </button>
    </Form>
  );
}

const fullDate = (value) => date(value);

export function SeasonComparison({ comparison, singleRow = false }) {
  if (!comparison) return null;
  const { current, previous, days } = comparison;
  const caption = (
    <>
      First {days} completed Manila calendar {days === 1 ? "day" : "days"} of
      each quarter. {fullDate(current.start)} to {fullDate(current.end)}{" "}
      compared with {fullDate(previous.start)} to {fullDate(previous.end)}.
      Counts roster joins outside the baseline, upward level moves, dated
      lessons, added materials, and gatherings marked held. Lesson delivery is
      unverified. “Unreported” marks a metric with no qualifying record.
    </>
  );
  if (singleRow) {
    return (
      <div className="season-comparison season-comparison-paired">
        <h3>Compared with the previous quarter</h3>
        <p className="fine" id="season-comparison-window">
          Q{current.q} {current.year} / Q{previous.q} {previous.year}. {caption}
        </p>
        <div
          className="season-comparison-scroll"
          tabIndex={0}
          role="region"
          aria-label="Quarter comparison"
        >
          <table aria-describedby="season-comparison-window">
            <thead>
              <tr>
                {quarterMetrics.map((label) => (
                  <th key={label} scope="col">
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              <tr>
                {quarterMetrics.map((label, index) => (
                  <td key={label}>
                    {current.counts[index] ?? "Unreported"} /{" "}
                    {previous.counts[index] ?? "Unreported"}
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    );
  }
  return (
    <div className="season-comparison">
      <h3>Two quarters, the same span</h3>
      <table>
        <caption>{caption}</caption>
        <thead>
          <tr>
            <th scope="col">Measure</th>
            <th scope="col">
              Q{current.q} {current.year}
            </th>
            <th scope="col">
              Q{previous.q} {previous.year}
            </th>
          </tr>
        </thead>
        <tbody>
          {quarterMetrics.map((label, index) => (
            <tr key={label}>
              <th scope="row">{label}</th>
              <td>{current.counts[index] ?? "Unreported"}</td>
              <td>{previous.counts[index] ?? "Unreported"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Milestone({ item, timeline }) {
  const Tag = timeline ? "h4" : "h3";
  const event = item.type !== "Promotion";
  const value = event ? item.attendance : item.moves;
  const compare = item.comparison;
  return (
    <li className="milestone-card">
      <time dateTime={item.date}>
        {date(item.date, { day: "2-digit", month: "short" })}
      </time>
      <div>
        <span className="label">{item.type}</span>
        <Tag>{item.title}</Tag>
        {event && (
          <p className="milestone-status">
            {[item.status, item.place].filter(Boolean).join(" · ")}
          </p>
        )}
        {value != null ? (
          <p className="milestone-value">
            <strong>{value}</strong>{" "}
            {event ? "attended" : value === 1 ? "upward move" : "upward moves"}
          </p>
        ) : null}
        {item.reason && <p>{item.reason}</p>}
        {compare && (
          <p className="milestone-comparison">
            {event ? (
              <>
                {compare.difference === 0
                  ? "Matches typical"
                  : `${compare.difference > 0 ? "+" : "−"}${Math.abs(compare.difference)} vs typical`}
                {" · "}
                {compare.median} median across {compare.samples} other held
                gatherings
              </>
            ) : compare.difference === 0 ? (
              "Matches the earlier average"
            ) : (
              `${compare.difference > 0 ? "+" : "−"}${Math.abs(compare.difference)} vs the earlier average`
            )}
            {!event && (
              <>
                {" "}
                · {compare.average} across {compare.samples} earlier promotion
                days
              </>
            )}
          </p>
        )}
        <details>
          <summary>
            The story<span className="sr-only"> · {item.title}</span>
          </summary>
          <p>{item.story}</p>
        </details>
      </div>
    </li>
  );
}

export function Milestones({ records, year, index }) {
  const { items, exceptions } = records;
  const byMonth = new Map();
  if (items.length > 12) {
    for (const item of items) {
      const month = item.date.slice(0, 7);
      if (!byMonth.has(month)) byMonth.set(month, []);
      byMonth.get(month).push(item);
    }
  }
  return (
    <section className="story" id="milestones" aria-label="Milestones">
      <div className="report-heading">
        <EditorialLabel index={index}>Milestones / {year}</EditorialLabel>
        <h2>Moments along the way</h2>
        <p>Gatherings and promotions mark the days worth revisiting.</p>
      </div>
      {!items.length && !exceptions.length ? (
        <p className="empty">No records yet</p>
      ) : (
        <>
          {items.length > 12
            ? [...byMonth].map(([month, entries]) => (
                <div key={month} className="month">
                  <h3>{date(month + "-01", { month: "long" })}</h3>
                  <ol>
                    {entries.map((item) => (
                      <Milestone key={item.key} item={item} timeline />
                    ))}
                  </ol>
                </div>
              ))
            : items.length > 0 && (
                <MilestoneRail>
                  {items.map((item) => (
                    <Milestone key={item.key} item={item} />
                  ))}
                </MilestoneRail>
              )}
          {exceptions.length > 0 && (
            <section
              className="milestone-exceptions"
              aria-label="Changes to gatherings"
            >
              <h3>Changes to gatherings</h3>
              <ol>
                {exceptions.map((item) => (
                  <Milestone key={item.key} item={item} timeline />
                ))}
              </ol>
            </section>
          )}
          <p className="fine">
            Typical attendance is the median of at least three other held
            gatherings with reported counts in the same Manila calendar year.
            Reported zeros count. Unreported and not-held gatherings are
            excluded.
          </p>
        </>
      )}
    </section>
  );
}
