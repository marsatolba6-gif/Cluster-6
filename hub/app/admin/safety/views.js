import Link from "next/link";
import {
  activity,
  activityTables,
  canUseSafety,
  quality,
  qualityChecks,
  snapshots,
} from "../../../lib/admin-safety";
import { demoEnabled } from "../../../lib/demo.mjs";
import { roles, levels } from "../../../lib/roster-input.mjs";
import { CaptureQuarter } from "./capture";
import "./safety.css";

const manila = new Intl.DateTimeFormat("en-PH", {
  timeZone: "Asia/Manila",
  dateStyle: "medium",
  timeStyle: "short",
});
function When({ value }) {
  return <time dateTime={value}>{manila.format(new Date(value))} Manila</time>;
}
function Pending() {
  return (
    <p>
      Run <code>06-data-safety.sql</code> to activate this section.
    </p>
  );
}

export async function DataQuality() {
  const checks = await quality();
  if (demoEnabled()) return null;
  const issues = checks ? qualityChecks.filter(([key]) => checks[key] > 0) : [];
  return (
    <section className="safety">
      <h2>Data quality</h2>
      {!checks ? (
        <Pending />
      ) : !issues.length ? (
        <p>No issues found in the current checks.</p>
      ) : (
        <ul className="quality-checks">
          {issues.map(([key, label, route]) => (
            <li key={key}>
              <Link href={"/admin/" + route}>
                {label}
                <strong aria-label={checks[key] + " issues"}>
                  {checks[key]}
                </strong>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function Snapshot({ item }) {
  const rows = [...levels, "Unassigned"];
  const subtotal = (role) =>
    rows.reduce((sum, level) => sum + (item.counts[role]?.[level] ?? 0), 0);
  return (
    <li>
      <details className="quarter-details">
        <summary>
          Q{item.quarter} {item.year} · {item.active_total} active ·{" "}
          <When value={item.captured_at} />
        </summary>
        <p>Saved by {item.captured_by}</p>
        {item.counts.quarterActivity && (
          <p>
            Quarter to capture date · {item.counts.quarterActivity.newPeople}{" "}
            new people · {item.counts.quarterActivity.levelMoves} upward level
            moves
          </p>
        )}
        {item.quarter === 4 && item.counts.yearActivity && (
          <p>
            Year to capture date · {item.counts.yearActivity.newPeople} new
            people · {item.counts.yearActivity.levelMoves} level moves
          </p>
        )}
        <table>
          <caption>Active roster by role and level</caption>
          <thead>
            <tr>
              <th scope="col">Level</th>
              {roles.map((role) => (
                <th scope="col" key={role}>
                  {role}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((level) => (
              <tr key={level}>
                <th scope="row">{level}</th>
                {roles.map((role) => (
                  <td key={role}>{item.counts[role]?.[level] ?? 0}</td>
                ))}
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <th scope="row">Total</th>
              {roles.map((role) => (
                <td key={role}>{subtotal(role)}</td>
              ))}
            </tr>
          </tfoot>
        </table>
      </details>
    </li>
  );
}

export async function SafetyTools({ user }) {
  if (!canUseSafety(user)) return null;
  const saved = await snapshots(user);
  return (
    <section className="safety">
      <h2>Snapshots and backup</h2>
      {!saved ? (
        <Pending />
      ) : (
        <>
          <div className="safety-actions">
            <CaptureQuarter />
            <a className="accent" href="/admin/api/backup" download>
              Export CSV backup
            </a>
          </div>
          <p>
            Snapshots capture today’s active roster in the current Manila
            quarter. CSV backup includes records and file paths.
          </p>
          {saved.length ? (
            <ul className="snapshot-list">
              {saved.map((item) => (
                <Snapshot key={item.id} item={item} />
              ))}
            </ul>
          ) : (
            <p>No snapshots saved yet.</p>
          )}
        </>
      )}
    </section>
  );
}

function searchValue(value, limit) {
  return typeof value === "string" ? value.trim().slice(0, limit) : "";
}
const actionLabels = {
  insert: "Created",
  update: "Updated",
  delete: "Deleted",
  import: "Imported",
  archive: "Archived",
  restore: "Restored",
  snapshot: "Saved snapshot",
};

export async function Activity({ user, query }) {
  if (demoEnabled())
    return (
      <>
        <h1>Activity</h1>
        <p>The live audit log is hidden in demo mode.</p>
      </>
    );
  const table =
    typeof query.table === "string" &&
    Object.hasOwn(activityTables, query.table)
      ? query.table
      : "";
  const person = searchValue(query.person, 160);
  const actor = searchValue(query.actor, 254);
  const page =
    typeof query.page === "string" && /^\d{1,6}$/.test(query.page)
      ? Math.max(1, Number(query.page))
      : 1;
  const results = await activity(user, { table, person, actor, page });
  function pageLink(number) {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries({
      table,
      person,
      actor,
      page: number,
    }))
      if (value) params.set(key, value);
    return "/admin/activity?" + params.toString();
  }
  return (
    <div className="safety">
      <h1>Activity</h1>
      {!results ? (
        <Pending />
      ) : (
        <>
          <form
            className="activity-filters"
            action="/admin/activity"
            method="get"
          >
            <label>
              Table
              <select name="table" defaultValue={table}>
                <option value="">All tables</option>
                {Object.entries(activityTables).map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Roster person
              <input
                type="search"
                name="person"
                defaultValue={person}
                maxLength={160}
                placeholder="Name or ID"
              />
            </label>
            <label>
              Changed by
              <input
                type="search"
                name="actor"
                defaultValue={actor}
                maxLength={254}
                placeholder="Email address"
              />
            </label>
            <button className="accent">Apply filters →</button>
          </form>
          <p>
            Roster person matches profile and level history changes. Times use
            Manila time.
          </p>
          {results.length ? (
            <ol className="audit-feed">
              {results.slice(0, 30).map((row) => (
                <li key={row.id}>
                  <div>
                    <strong>
                      {actionLabels[row.action] ?? row.action} ·{" "}
                      {activityTables[row.table_name] ?? row.table_name}
                    </strong>
                    {row.person_name && <span>{row.person_name}</span>}
                    <small>
                      {row.actor_email ?? "Database maintenance"} ·{" "}
                      <When value={row.created_at} />
                    </small>
                  </div>
                  <details>
                    <summary>Details</summary>
                    <p>{row.summary}</p>
                    <small>Record ID · {row.record_id}</small>
                  </details>
                </li>
              ))}
            </ol>
          ) : (
            <p>No matching activity.</p>
          )}
          {(page > 1 || results.length > 30) && (
            <div className="safety-actions" aria-label="Activity pages">
              {page > 1 && <Link href={pageLink(page - 1)}>← Previous</Link>}
              <span>Page {page}</span>
              {results.length > 30 && (
                <Link href={pageLink(page + 1)}>Next →</Link>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
