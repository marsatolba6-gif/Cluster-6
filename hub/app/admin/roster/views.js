import Link from "next/link";
import { notFound } from "next/navigation";
import { rosterRows, rosterPerson } from "../../../lib/roster";
import {
  roles,
  levels,
  manilaDay,
  rosterSince,
} from "../../../lib/roster-input.mjs";
import { demoEnabled } from "../../../lib/demo.mjs";
import { PersonForm, StatusForm, BulkForm } from "./forms";
import { getBaselineCandidate, getRosterBaseline } from "../../../lib/content";
import TidyNames from "./TidyNames";
import { tidyPersonName } from "../../../lib/person-name.mjs";
import BaselineForm from "./BaselineForm";
import "./roster.css";

export async function Roster({ query, sections, admin }) {
  const demo = demoEnabled();
  const canWrite = admin && !demo;
  const selected = sections[1];
  if (sections.length > 3 || (sections.length === 3 && sections[2] !== "edit"))
    notFound();
  if (selected === "tidy") {
    if (!canWrite || sections.length !== 2) notFound();
    const suggestions = (await rosterRows({ status: "all" }))
      .map((person) => ({
        ...person,
        cleaned: tidyPersonName(person.name),
      }))
      .filter((person) => person.cleaned !== person.name);
    return (
      <>
        <Back />
        <h1>Tidy names</h1>
        <TidyNames suggestions={suggestions} />
      </>
    );
  }
  if (selected === "baseline") {
    if (!canWrite || sections.length !== 2) notFound();
    const saved = await getRosterBaseline();
    const today = manilaDay();
    const requested = query.through;
    const through =
      typeof requested === "string" &&
      /^\d{4}-\d{2}-\d{2}$/.test(requested) &&
      !Number.isNaN(Date.parse(requested)) &&
      new Date(requested).toISOString().slice(0, 10) === requested &&
      requested >= "0001-01-01" &&
      requested <= today
        ? requested
        : null;
    const candidate = saved ? null : await getBaselineCandidate(through);
    return (
      <>
        <Back />
        <h1>Roster baseline</h1>
        {!saved && candidate?.import_date && (
          <form action="/admin/roster/baseline" className="roster-form">
            <label>
              Include entries made through (Manila time)
              <input
                type="date"
                name="through"
                required
                max={today}
                defaultValue={candidate.import_date}
              />
            </label>
            <button className="send">Preview people count</button>
          </form>
        )}
        <BaselineForm
          baseline={
            saved
              ? {
                  baseline_date: saved.baseline_date,
                  import_date: saved.import_date,
                  headcount: saved.person_ids.length,
                }
              : null
          }
          candidate={candidate}
          today={today}
        />
      </>
    );
  }
  if (selected === "new" || selected === "bulk") {
    if (!canWrite || sections.length !== 2) notFound();
    return (
      <>
        <Back />
        <h1>{selected === "new" ? "Add person" : "Bulk add"}</h1>
        {selected === "new" ? <PersonForm today={manilaDay()} /> : <BulkForm />}
      </>
    );
  }
  if (selected) {
    const result = await rosterPerson(selected);
    if (!result) notFound();
    const { person, history } = result;
    if (sections[2] === "edit") {
      if (!canWrite) notFound();
      return (
        <>
          <Back />
          <h1>Edit person</h1>
          <PersonForm person={person} today={manilaDay()} />
        </>
      );
    }
    return (
      <>
        <Back />
        <h1>{person.name}</h1>
        <p>
          {person.role} · {person.level ?? "No level"} ·{" "}
          {person.is_active ? "Active" : "Archived"}
        </p>
        <p>
          On roster since{" "}
          <time dateTime={rosterSince(person)}>{rosterSince(person)}</time> ·
          Manila time
        </p>
        {canWrite && (
          <div className="roster-actions">
            <Link href={"/admin/roster/" + person.id + "/edit"}>
              Edit person
            </Link>
            <StatusForm person={person} />
          </div>
        )}
        <section>
          <h2>Level history</h2>
          {history.length ? (
            <ol className="roster-history">
              {history.map((entry, index) => (
                <li key={entry.id ?? index}>
                  <time dateTime={entry.effective_date}>
                    {entry.effective_date}
                  </time>
                  <span>
                    {entry.is_starting_level
                      ? "Starting level: "
                      : (entry.from_level ?? "No level") + " → "}
                    {entry.to_level ?? "No level"}
                  </span>
                  <small>
                    Recorded{" "}
                    {new Date(entry.changed_at).toLocaleString("en-PH", {
                      timeZone: "Asia/Manila",
                      dateStyle: "medium",
                      timeStyle: "short",
                    })}
                  </small>
                </li>
              ))}
            </ol>
          ) : (
            <p>No level changes recorded.</p>
          )}
        </section>
      </>
    );
  }
  const q = typeof query.q === "string" ? query.q.trim().slice(0, 120) : "";
  const select = (choices, value, fallback = "") =>
    choices.includes(value) ? value : fallback;
  const role = select(roles, query.role);
  const level = select(["none", ...levels], query.level);
  const status = select(["active", "archived", "all"], query.status, "active");
  const sort = select(["az", "za", "new"], query.sort, "az");
  const people = await rosterRows({ q, role, level, status, sort });
  return (
    <>
      <h1>Roster</h1>
      {canWrite ? (
        <div className="roster-actions">
          <Link href="/admin/roster/new">Add person</Link>
          <Link href="/admin/roster/bulk">Bulk add</Link>
          <Link href="/admin/roster/baseline">Roster baseline</Link>
          <Link href="/admin/roster/tidy">Tidy names</Link>
        </div>
      ) : (
        <p>
          {demo
            ? "Demo roster is read-only."
            : "Editors can view the roster and level history."}
        </p>
      )}
      {query.saved === "1" && (
        <p className="toast" role="status">
          Roster saved.
        </p>
      )}
      <form className="roster-filters" method="get" action="/admin/roster">
        <label className="roster-search">
          Name
          <input type="search" name="q" maxLength={120} defaultValue={q} />
        </label>
        <label>
          Role
          <select name="role" defaultValue={role}>
            <option value="">All roles</option>
            {roles.map((value) => (
              <option key={value}>{value}</option>
            ))}
          </select>
        </label>
        <label>
          Level
          <select name="level" defaultValue={level}>
            <option value="">All levels</option>
            <option value="none">No level</option>
            {levels.map((value) => (
              <option key={value}>{value}</option>
            ))}
          </select>
        </label>
        <label>
          Status
          <select name="status" defaultValue={status}>
            <option value="active">Active</option>
            <option value="archived">Archived</option>
            <option value="all">All statuses</option>
          </select>
        </label>
        <label>
          Sort
          <select name="sort" defaultValue={sort}>
            <option value="az">Name A–Z</option>
            <option value="za">Name Z–A</option>
            <option value="new">Newest added</option>
          </select>
        </label>
        <button type="submit">Apply filters →</button>
      </form>
      <p>
        {people.length} {people.length === 1 ? "person" : "people"}
      </p>
      <ul className="roster-list">
        {people.map((person) => (
          <li key={person.id}>
            <Link href={"/admin/roster/" + person.id}>
              <strong>{person.name}</strong>
              <small>
                {person.role} · {person.level ?? "No level"}
                {!person.is_active && " · Archived"}
              </small>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}

function Back() {
  return (
    <Link className="accent" href="/admin/roster">
      ← Roster
    </Link>
  );
}
