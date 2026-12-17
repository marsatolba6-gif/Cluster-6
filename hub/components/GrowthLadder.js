import { Figure } from "./ReportControls";
export default function GrowthLadder({ levels, counts, children }) {
  const max = Math.max(1, ...counts);
  return (
    <figure>
      <ol className="ladder">
        {levels.map((level, i) => (
          <li
            key={level}
            style={{
              "--step": i,
              "--tone": "var(--level-" + (i + 1) + ")",
            }}
          >
            <span className="label">{level}</span>
            <strong>
              <Figure value={counts[i]} />
            </strong>
            <span className="track" aria-hidden="true">
              {counts[i] > 0 && (
                <span style={{ width: (counts[i] / max) * 100 + "%" }} />
              )}
            </span>
          </li>
        ))}
      </ol>
      <figcaption>{children}</figcaption>
    </figure>
  );
}

// The dashboard uses a fixed staircase. Quarter pages retain their mini ladder.
export function AnnualLadder({ levels, counts, total, arrivals, children }) {
  const empty = counts.every((n) => n === null);
  const max = Math.max(1, ...counts);
  return (
    <figure>
      <ol className={"steps" + (empty ? " steps-empty" : "")}>
        {levels.map((name, i) => {
          const n = counts[i];
          return (
            <li
              key={name}
              style={{
                "--step": i,
                "--tone": "var(--level-" + (i + 1) + ")",
                "--share": (100 * n) / max + "%",
              }}
            >
              <strong>
                <Figure
                  value={n}
                  emptyLabel={total ? "Not yet reported" : "No records yet"}
                />
              </strong>
              <span className="label">{name}</span>
              {!empty && (
                <small>
                  {Math.round((n / total) * 100)}%
                  {arrivals?.[i] != null && <> · +{arrivals[i]} this year</>}
                </small>
              )}
            </li>
          );
        })}
      </ol>
      <figcaption>
        {children ??
          (empty ? (
            total ? (
              "Not yet reported · No levels assigned."
            ) : (
              "No records yet"
            )
          ) : (
            <>
              People on record, not a measure of discipleship outcomes. Shares
              use all active people, including those without a level.{" "}
              {arrivals &&
                (arrivals[0] === null
                  ? "No promotion records yet this year."
                  : "Plus figures count distinct people promoted into each level this year, including those later archived. First assignments are excluded.")}
              <span className="bar-caption">
                {" "}
                Bar length is relative to the largest group.
              </span>
            </>
          ))}
      </figcaption>
    </figure>
  );
}
