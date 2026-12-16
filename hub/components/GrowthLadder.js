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
