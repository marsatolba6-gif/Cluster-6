import Form from "next/form";
import { date } from "./ui";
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
      Counts roster joins outside the baseline and changes between assigned levels.
      “Unreported” marks a metric with no qualifying record.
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
