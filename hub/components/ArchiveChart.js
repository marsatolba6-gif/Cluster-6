"use client";

import { useId, useState } from "react";
import { Hint } from "./ReportControls";
import { RosterStart, date } from "./ui";

const monthName = (point, options = { month: "short" }) =>
  date(point.through, options);

function pointLabel(point) {
  return (
    (point.start ? "Start, " : "") +
    date(point.through) +
    " · " +
    point.people +
    (point.people === 1 ? " person" : " people")
  );
}

export default function ArchiveChart({
  growth: { points, summary, latest },
  baseline,
}) {
  const id = useId();
  const [list, setList] = useState(false);
  const [active, setActive] = useState(null);
  const recorded = points.filter((point) => point.people != null);
  const low = baseline?.count ?? recorded[0]?.people ?? 0;
  const high = Math.max(low, ...recorded.map((point) => point.people));
  const x = (index) => (index * 100) / Math.max(1, points.length - 1);
  const y = (count) =>
    high === low ? 50 : (100 * (high - count)) / (high - low);
  const runs = [];
  for (let i = 1; i < points.length; i++) {
    if (points[i - 1].people == null || points[i].people == null) continue;
    runs.push(
      `M ${x(i - 1)} ${y(points[i - 1].people)} H ${x(i)} V ${y(points[i].people)}`,
    );
  }

  function toggle(event) {
    event.preventDefault();
    setActive(null);
    setList(!list);
  }

  const acrossYears =
    summary &&
    summary.first.month.slice(0, 4) !== summary.last.month.slice(0, 4);
  const summaryMonth = (point) =>
    monthName(point) + (acrossYears ? " ’" + point.month.slice(2, 4) : "");
  return (
    <section
      className="archive-chart growth-over-time"
      id="growth-over-time"
      aria-labelledby={id + "-heading"}
    >
      <div className="growth-heading">
        <h2 id={id + "-heading"}>Growth over time</h2>
        <Hint inline label="Growth over time">
          The first import counts as the starting roster, so it isn’t counted as
          new people. Months with no changes stay blank.
        </Hint>
      </div>
      {!summary ? (
        <>
          {baseline && (
            <p>
              <RosterStart opening={baseline} />
            </p>
          )}
          <p className="fine">
            Month-by-month growth will appear here as people join or move up.
          </p>
        </>
      ) : (
        <>
          <div
            id={id + "-view"}
            aria-label={list ? "Growth records" : undefined}
          >
            {list ? (
              <ol className="chart-records">
                {points.map((point, index) => (
                  <li key={index}>
                    {point.people == null
                      ? monthName(point) + " · No changes"
                      : pointLabel(point)}
                  </li>
                ))}
              </ol>
            ) : (
              <figure
                className="growth-plot"
                aria-label="People on record by month"
              >
                <div className="growth-axis" aria-hidden="true">
                  <span style={{ top: y(high) + "%" }}>{high}</span>
                  {high !== low && (
                    <span style={{ top: y(low) + "%" }}>{low}</span>
                  )}
                </div>
                <div
                  className="growth-track"
                  onPointerLeave={(event) => {
                    if (event.pointerType === "mouse") setActive(null);
                  }}
                >
                  <svg
                    viewBox="0 0 100 100"
                    preserveAspectRatio="none"
                    aria-hidden="true"
                  >
                    {[0, 50, 100].map((grid) => (
                      <line
                        key={grid}
                        x1="0"
                        x2="100"
                        y1={grid}
                        y2={grid}
                        vectorEffect="non-scaling-stroke"
                      />
                    ))}
                    {runs.length > 0 && (
                      <path
                        d={runs.join(" ")}
                        vectorEffect="non-scaling-stroke"
                      />
                    )}
                  </svg>
                  {points.map((point, index) => (
                    <div
                      className="growth-position"
                      key={index}
                      style={{ left: x(index) + "%" }}
                    >
                      <span className="growth-month" aria-hidden="true">
                        {point.start
                          ? "Start"
                          : monthName(point, { month: "narrow" })}
                      </span>
                      {point.people != null && (
                        <button
                          type="button"
                          className="growth-point"
                          style={{
                            "--point-y": y(point.people) + "%",
                            "--point-width": `min(44px, ${98 / Math.max(1, points.length - 1)}cqw)`,
                          }}
                          aria-label={pointLabel(point)}
                          aria-pressed={active === index}
                          onFocus={() => setActive(index)}
                          onBlur={() => setActive(null)}
                          onPointerEnter={(event) => {
                            if (event.pointerType === "mouse") setActive(index);
                          }}
                          onClick={() => setActive(index)}
                          onKeyDown={(event) => {
                            if (event.key === "Escape") setActive(null);
                          }}
                        />
                      )}
                    </div>
                  ))}
                </div>
                {active !== null && (
                  <output className="growth-point-detail">
                    {pointLabel(points[active])}
                  </output>
                )}
              </figure>
            )}
          </div>
          <p className="growth-summary">
            {summaryMonth(summary.first)} {summary.first.people} →{" "}
            {summaryMonth(summary.last)} {summary.last.people}
            {" · "}
            {summary.joined} joined, {summary.movedUp} moved up
          </p>
          <a
            className="growth-records-link"
            href={"#" + id + "-view"}
            aria-controls={id + "-view"}
            onClick={toggle}
          >
            {list ? "Back to chart" : "Browse as records"}
          </a>
        </>
      )}
      {latest && baseline && (
        <p className="fine">
          Last update: <time dateTime={latest}>{date(latest)}</time>
        </p>
      )}
    </section>
  );
}
