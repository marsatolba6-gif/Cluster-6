"use client";

import { useId, useState } from "react";
import { date } from "./ui";

const sum = (counts) => counts.reduce((total, value) => total + value, 0);
const monthName = (month) => date(month + "-01", { month: "long" });

function monthSummary(point, levels) {
  return point.counts === null
    ? "Unreported"
    : levels
        .map((level, index) => level + " " + point.counts[index])
        .join(" · ");
}

export default function LevelTimeline({ months, levels }) {
  const [list, setList] = useState(false);
  const [active, setActive] = useState(null);
  const content = useId();
  const recorded = months.filter(
    (point) => point.counts && sum(point.counts) > 0,
  );
  const latest = recorded.at(-1);
  if (!latest)
    return (
      <p className="fine">
        No leadership levels are on record for this year yet.
      </p>
    );
  if (recorded.length === 1) {
    const groups = levels.flatMap((level, index) =>
      latest.counts[index] ? [latest.counts[index] + " at " + level] : [],
    );
    return (
      <p className="fine">
        By {date(latest.through)}, the roster had {groups.join(", ")}.
      </p>
    );
  }

  const selected = months.find((point) => point.month === active) || latest;
  const peak = Math.max(
    1,
    ...months.map(({ counts }) => (counts === null ? 0 : sum(counts))),
  );

  return (
    <figure className="levels-chart">
      <div className="archive-chart-controls">
        <ul className="levels-legend" aria-label="Leadership levels">
          {levels.map((level, index) => (
            <li key={level}>
              <span
                className="level-ink"
                aria-hidden="true"
                style={{ "--level-color": "var(--level-" + (index + 1) + ")" }}
              />
              {level}
            </li>
          ))}
        </ul>
        <button
          type="button"
          className="accent"
          aria-controls={content}
          aria-pressed={list}
          onClick={() => setList(!list)}
        >
          {list ? "Return to chart" : "Browse as records"}
        </button>
      </div>
      <div id={content}>
        {list ? (
          <ol className="chart-records">
            {months.map((point) => (
              <li key={point.month}>
                {monthName(point.month)} · {monthSummary(point, levels)}
              </li>
            ))}
          </ol>
        ) : (
          <>
            <div
              className="levels-plot"
              role="group"
              aria-label="Monthly stacked leadership level counts"
            >
              {months.map((point) => (
                <button
                  className="levels-month"
                  key={point.month}
                  type="button"
                  aria-label={
                    monthName(point.month) + " · " + monthSummary(point, levels)
                  }
                  aria-pressed={point === selected}
                  onFocus={() => setActive(point.month)}
                  onClick={() => setActive(point.month)}
                  onPointerEnter={(event) => {
                    if (event.pointerType === "mouse") setActive(point.month);
                  }}
                >
                  <span className="levels-track" aria-hidden="true">
                    {point.counts === null ? (
                      <span className="levels-gap">—</span>
                    ) : sum(point.counts) === 0 ? (
                      <span className="levels-zero">0</span>
                    ) : (
                      point.counts.map(
                        (count, index) =>
                          count > 0 && (
                            <span
                              key={levels[index]}
                              className="level-ink"
                              style={{
                                "--level-color":
                                  "var(--level-" + (index + 1) + ")",
                                "--share": (count / peak) * 100 + "%",
                              }}
                            />
                          ),
                      )
                    )}
                  </span>
                  <span aria-hidden="true">
                    {date(point.month + "-01", { month: "short" })}
                  </span>
                </button>
              ))}
            </div>
            <output className="chart-tooltip" aria-live="polite">
              {monthName(selected.month)} · {monthSummary(selected, levels)}
            </output>
          </>
        )}
      </div>
      <figcaption className="fine">
        Counts people at each assigned level at month end, or through{" "}
        {date(months.at(-1).through)} for the last month shown. Reconstructed
        from roster starts and effective level dates in Manila, including people
        later archived. People without a level are excluded. A dash marks a
        month with no roster join or level change on file.
      </figcaption>
    </figure>
  );
}
