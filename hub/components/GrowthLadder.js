import { rosterGoalScopes } from "../lib/goal-config.mjs";
import { Figure } from "./ReportControls";
export default function GrowthLadder({ levels, counts, children }) {
  const max = Math.max(1, ...counts);
  if (!counts.some((count) => count > 0))
    return (
      <p className="fine">
        {children ?? "No leadership levels are on record yet."}
      </p>
    );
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
export function AnnualLadder({
  levels,
  counts,
  total,
  arrivals,
  goals,
  children,
}) {
  const empty = !counts.some((n) => n > 0);
  const targets = goals?.targets ?? {};
  const max = Math.max(
    1,
    ...counts,
    ...levels.map((level) => targets[level] ?? 0),
  );
  const hasLevelTargets = levels.some((level) => targets[level] != null);
  const aggregate = goals
    ? rosterGoalScopes
        .map((scope, i) => ({
          scope,
          target: targets[scope],
          value: i === 2 ? total || null : goals.roles[i],
        }))
        .filter(({ target }) => target != null)
    : [];
  if (empty && !Object.values(targets).some((value) => value != null))
    return (
      <p className="fine">
        {children ?? "No leadership levels are on record yet."}
      </p>
    );
  const progress = (value, target) => `${value ?? "—"} of ${target}`;
  return (
    <figure>
      <ol className="steps">
        {levels.map((name, i) => {
          const n = counts[i];
          const target = targets[name];
          const value = n ?? (total > 0 ? 0 : null);
          return (
            <li
              key={name}
              className={n > 0 ? undefined : "step-ghost"}
              style={{
                "--step": i,
                "--tone": "var(--level-" + (i + 1) + ")",
                "--share": (100 * n) / max + "%",
                "--target-share":
                  target == null ? undefined : (100 * target) / max + "%",
              }}
            >
              <span className="step-fill" aria-hidden="true" />
              {target != null && (
                <span className="step-target" aria-hidden="true" />
              )}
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
              {target != null && (
                <small className="goal-progress">
                  {progress(value, target)}{" "}
                  <span className="sr-only">target</span>
                </small>
              )}
            </li>
          );
        })}
      </ol>
      {aggregate.length > 0 && (
        <ul
          className="roster-goal-progress"
          aria-label={goals.year + " roster targets"}
        >
          {aggregate.map(({ scope, value, target }) => (
            <li key={scope}>
              <span>{scope}</span>
              <span>{progress(value, target)}</span>
            </li>
          ))}
        </ul>
      )}
      <figcaption>
        {goals?.historical ? (
          <>
            Roster at December 31, {goals.year}, reconstructed from recorded
            start dates and level changes. It includes people later archived.
            Shares include people without an assigned level.
          </>
        ) : (
          (children ??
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
              {!hasLevelTargets && (
                <span className="bar-caption">
                  {" "}
                  Step fill is relative to the largest group.
                </span>
              )}
            </>
          )))
        )}
        {goals && (
          <span className="bar-caption">
            {" "}
            Counts toward {goals.year} roster targets.
            {hasLevelTargets &&
              " The blue lines mark targets on the same scale as the step fills."}
            {!(total > 0) && " A dash means there is no roster to compare yet."}
          </span>
        )}
      </figcaption>
    </figure>
  );
}
