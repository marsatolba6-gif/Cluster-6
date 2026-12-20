import { Figure } from "./ReportControls";
export default function GrowthLadder({ levels, counts, children }) {
  const max = Math.max(1, ...counts);
  const empty = !counts.some((count) => count > 0);
  return (
    <figure>
      <ol className={empty ? "ladder mini-ladder-empty" : "ladder"}>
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
              {empty ? (
                <span className="unreported" aria-hidden="true">
                  —
                </span>
              ) : (
                <Figure value={counts[i]} />
              )}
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
  const empty = !counts.some((n) => n > 0);
  const max = Math.max(1, ...counts);
  return (
    <figure>
      <ol className="steps">
        {levels.map((name, i) => {
          const n = counts[i];
          return (
            <li
              key={name}
              className={n > 0 ? undefined : "step-ghost"}
              style={{
                "--step": i,
                "--tone": "var(--level-" + (i + 1) + ")",
                "--share": (100 * n) / max + "%",
              }}
            >
              <span className="step-fill" aria-hidden="true" />
              <strong>
                {empty ? (
                  <span className="unreported" aria-hidden="true">
                    —
                  </span>
                ) : (
                  <Figure value={n} emptyLabel="Not yet reported" />
                )}
              </strong>
              <span className="label">{name}</span>
              {!empty && (
                <small>
                  {total > 0 ? Math.round((n / total) * 100) + "%" : ""}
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
            "The steps fill when active people have an assigned leadership level."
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
                Step fill is relative to the largest group.
              </span>
            </>
          ))}
      </figcaption>
    </figure>
  );
}
