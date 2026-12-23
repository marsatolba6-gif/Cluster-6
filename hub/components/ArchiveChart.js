"use client";

import { useId, useState } from "react";
import { ChartScaffold, EditorialLabel, date } from "./ui";

const monthName = (month) => date(month + "-01", { month: "long" });
const chartWidth = 720;
const chartHeight = 264;
const left = 52;
const right = 18;
const top = 26;
const plotHeight = 190;

function segments(points, field, x, y) {
  const paths = [];
  let active = "";
  points.forEach((point, index) => {
    if (point[field] == null) {
      if (active) paths.push(active);
      active = "";
    } else {
      active += active
        ? ` H ${x(index)} V ${y(point[field])}`
        : `M ${x(index)} ${y(point[field])}`;
    }
  });
  if (active) paths.push(active);
  return paths;
}

function recordsLine(point, showMoves) {
  const label = point.baseline
    ? (point.carried ? "Opening roster · " : "Roster baseline · ") +
      date(point.through)
    : monthName(point.month);
  if (point.people == null) return label + " · Unreported";
  return (
    label +
    " · " +
    point.people +
    (point.people === 1 ? " person on record" : " people on record") +
    (showMoves
      ? " · " +
        point.moves +
        (point.moves === 1
          ? " cumulative level move"
          : " cumulative level moves")
      : "")
  );
}

export default function ArchiveChart({ points, year }) {
  const [showMoves, setShowMoves] = useState(false);
  const [list, setList] = useState(false);
  const [pointIndex, selectPoint] = useState(null);
  const viewId = useId();
  const available = points.filter((point) => point.people != null);
  if (available.length < 3 && !available.some((point) => point.baseline))
    return (
      <div className="archive-chart">
        <div className="report-heading">
          <EditorialLabel index="03">Growth over time / {year}</EditorialLabel>
          <h2>How the roster took shape</h2>
        </div>
        <ChartScaffold>
          The chart appears once a baseline is set for this year or three months
          have roster records.
        </ChartScaffold>
      </div>
    );

  const movesAvailable = available.some((point) => point.moves > 0);
  const peak = Math.max(
    ...available.map((point) =>
      Math.max(point.people, showMoves ? point.moves : 0),
    ),
  );
  const tickStep = Math.max(1, Math.ceil(peak / 4));
  const max = tickStep * 4;
  const intervals = Math.max(1, points.length - 1);
  const x = (index) => left + (index * (chartWidth - left - right)) / intervals;
  const y = (n) => top + plotHeight * (1 - n / max);
  const series = showMoves ? ["people", "moves"] : ["people"];
  const point =
    points[pointIndex ?? -1] ?? points.findLast((item) => item.people != null);

  return (
    <figure className="archive-chart">
      <div className="report-heading">
        <EditorialLabel index="03">Growth over time / {year}</EditorialLabel>
        <h2>How the roster took shape</h2>
      </div>
      <div className="archive-chart-controls">
        <div className="chart-key">
          <span className="chart-swatch people" />
          People on record
        </div>
        {movesAvailable && (
          <label className="chart-key">
            <input
              type="checkbox"
              checked={showMoves}
              onChange={(event) => setShowMoves(event.target.checked)}
            />
            <span className="chart-swatch moves" />
            Cumulative level moves
          </label>
        )}
        <button
          type="button"
          className="accent"
          aria-controls={viewId}
          aria-pressed={list}
          onClick={() => setList(!list)}
        >
          {list ? "Return to chart" : "Browse chart as records"}
        </button>
      </div>
      <div id={viewId}>
        {list ? (
          <ol className="chart-records">
            {points.map((item) => (
              <li key={item.baseline ? "baseline" : item.month}>
                {recordsLine(item, showMoves)}
              </li>
            ))}
          </ol>
        ) : (
          <>
            <div className="chart-plot">
              <svg
                viewBox={`0 0 ${chartWidth} ${chartHeight}`}
                width={chartWidth}
                height={chartHeight}
                aria-hidden="true"
              >
                {[0, 1, 2, 3, 4].map((tick) => (
                  <g key={tick}>
                    <line
                      className="chart-grid"
                      x1={left}
                      x2={chartWidth - right}
                      y1={y(tick * tickStep)}
                      y2={y(tick * tickStep)}
                    />
                    <text
                      x={left - 9}
                      y={y(tick * tickStep) + 5}
                      textAnchor="end"
                    >
                      {tick * tickStep}
                    </text>
                  </g>
                ))}
                {series.map((field) => (
                  <g className={"chart-ink " + field} key={field}>
                    {segments(points, field, x, y).map((path) => (
                      <path key={path} d={path} />
                    ))}
                    {points.map(
                      (item, index) =>
                        item[field] != null && (
                          <circle
                            key={item.baseline ? "baseline" : item.month}
                            cx={x(index)}
                            cy={y(item[field])}
                            r={point === item ? 6 : 4}
                          />
                        ),
                    )}
                  </g>
                ))}
                {points.map((item, index) => (
                  <g
                    key={item.baseline ? "baseline" : item.month}
                    className={index % 2 ? "minor-month" : undefined}
                  >
                    {item.people == null && (
                      <line
                        className="chart-gap"
                        x1={x(index) - 4}
                        x2={x(index) + 4}
                        y1={y(0) + 8}
                        y2={y(0) + 8}
                      />
                    )}
                    <text
                      className="chart-month"
                      x={x(index)}
                      y={chartHeight - 18}
                      textAnchor="middle"
                    >
                      {item.baseline
                        ? "Start"
                        : date(item.month + "-01", { month: "short" })}
                    </text>
                  </g>
                ))}
              </svg>
              <div
                className="chart-targets"
                role="group"
                aria-label="Monthly chart values"
              >
                {points.map((item, index) => (
                  <button
                    key={item.baseline ? "baseline" : item.month}
                    type="button"
                    aria-label={recordsLine(item, showMoves)}
                    aria-pressed={point === item}
                    style={{
                      left: (x(index) / chartWidth) * 100 + "%",
                      width:
                        ((chartWidth - left - right) / chartWidth / intervals) *
                          100 +
                        "%",
                    }}
                    onPointerEnter={() => selectPoint(index)}
                    onFocus={() => selectPoint(index)}
                    onClick={() => selectPoint(index)}
                  >
                    <span className="sr-only">{monthName(item.month)}</span>
                  </button>
                ))}
              </div>
            </div>
            <output className="chart-tooltip" aria-live="polite">
              {recordsLine(point, showMoves)}
            </output>
          </>
        )}
      </div>
      <figcaption>
        People on record starts with the baseline where available, then counts
        other roster joins by On roster since, including people later archived.
        A month is shown when a join or effective level change is on file.
        Unreported months stay blank in the chart.
        {movesAvailable &&
          " The optional series counts upward level moves in the selected year, including repeat moves."}
      </figcaption>
    </figure>
  );
}
