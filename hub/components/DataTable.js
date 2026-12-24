"use client";
import { useState, useRef, useEffect, useSyncExternalStore } from "react";
import { date } from "./ui";
import { Figure, Hint } from "./ReportControls";

const roles = ["Leader", "Disciple"];
const columns = { name: "Name", role: "Role", level: "Leadership level" };
const desktopQuery = "(min-width: 768px)";
function subscribeViewport(onChange) {
  const media = window.matchMedia(desktopQuery);
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
}
const desktopSnapshot = () => window.matchMedia(desktopQuery).matches;
const mobileServerSnapshot = () => false;

export default function DataTable({ people, levels }) {
  const desktop = useSyncExternalStore(
    subscribeViewport,
    desktopSnapshot,
    mobileServerSnapshot,
  );
  const dialog = useRef(null);
  const [selected, selectPerson] = useState(null);
  useEffect(() => {
    if (selected) dialog.current.showModal();
  }, [selected]);
  function historyButton(p) {
    return (
      <button
        className="history-open accent"
        aria-label={"Level history for " + p.name}
        aria-haspopup="dialog"
        onClick={() => selectPerson(p)}
      >
        History <span aria-hidden="true">→</span>
      </button>
    );
  }
  const [query, search] = useState(""),
    [role, setRole] = useState(""),
    [level, setLevel] = useState(""),
    [[key, direction], sort] = useState(["name", 1]);
  // Sort levels by progression, with unassigned people last in ascending order.
  const rank = (l) => (l ? levels.indexOf(l) : levels.length);
  const normalize = (text) =>
    text
      .normalize("NFD")
      .replace(/\p{M}/gu, "")
      .toLowerCase()
      .trim()
      .replace(/\s+/g, " ");
  const term = normalize(query);
  const rows = people
    .filter(
      (p) =>
        normalize(p.name).includes(term) &&
        (!role || role === p.role) &&
        (!level || level === (p.level || "Unassigned")),
    )
    .sort(
      (a, b) =>
        direction *
        (key === "level"
          ? rank(a.level) - rank(b.level)
          : a[key].localeCompare(b[key])),
    );
  function heading(k) {
    return (
      <button
        aria-label={
          columns[k] +
          (key === k
            ? direction === 1
              ? ", ascending"
              : ", descending"
            : "") +
          ". Sort " +
          (key === k && direction === 1 ? "descending" : "ascending")
        }
        onClick={() => sort([k, key === k ? -direction : 1])}
      >
        {columns[k]} {key === k ? (direction === 1 ? "↑" : "↓") : "↕"}
      </button>
    );
  }
  function badge(l) {
    return (
      <span className={l === "Multiplying" ? "accent" : "text-[#C1C3CA]"}>
        {l || "Unassigned"}
      </span>
    );
  }
  return (
    <div className="roster grid gap-9">
      <section>
        <div className="stats">
          {["Total people", ...roles].map((r, i) => (
            <div key={r} className="stat-tile">
              <small>{i ? r + "s" : r}</small>
              <Hint label={i ? r + "s" : r} inline>
                {i
                  ? "Active roster entries with the " + r + " role."
                  : "Everyone with an active roster entry."}
              </Hint>
              <strong className="block text-3xl">
                <Figure
                  value={
                    i
                      ? people.filter((p) => p.role === r).length
                      : people.length
                  }
                />
              </strong>
            </div>
          ))}
        </div>
        {people.length > 0 && (
          <small>Unassigned · {people.filter((p) => !p.level).length}</small>
        )}
      </section>
      <section>
        <h2>Leadership roster</h2>
        <p className="roster-note">
          Search records or open History to see level changes.
        </p>
        <div className="grid md:grid-cols-[1fr_auto_auto] my-4 gap-3">
          <input
            type="search"
            value={query}
            aria-label="Search by name"
            placeholder="Search by name"
            onChange={(e) => search(e.target.value)}
          />
          <select
            aria-label="Role"
            value={role}
            onChange={(e) => setRole(e.target.value)}
          >
            <option value="">All roles</option>
            {roles.map((r) => (
              <option key={r}>{r}</option>
            ))}
          </select>
          <select
            aria-label="Leadership level"
            value={level}
            onChange={(e) => setLevel(e.target.value)}
          >
            <option value="">All levels</option>
            {[...levels, "Unassigned"].map((l) => (
              <option key={l}>{l}</option>
            ))}
          </select>
        </div>
        <div className="roster-status">
          <p role="status">
            {!rows.length
              ? "No matching people."
              : rows.length === people.length
                ? rows.length + (rows.length === 1 ? " person" : " people")
                : rows.length + " of " + people.length + " people"}
          </p>
          {(query || role || level) && (
            <button
              className="accent"
              onClick={() => {
                search("");
                setRole("");
                setLevel("");
              }}
            >
              Clear filters
            </button>
          )}
        </div>
        {desktop ? (
          <table
            aria-label="Active leadership roster"
            className="w-full mt-4 text-left"
          >
            <thead>
              <tr>
                {Object.keys(columns).map((k) => (
                  <th
                    key={k}
                    className="py-3 font-normal"
                    aria-sort={
                      key !== k
                        ? "none"
                        : direction === 1
                          ? "ascending"
                          : "descending"
                    }
                  >
                    {heading(k)}
                  </th>
                ))}
                <th className="font-normal text-right">Level history</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((p) => (
                <tr key={p.key} className="border-t border-[#303030]">
                  <td className="py-3">{p.name}</td>
                  <td>{p.role}</td>
                  <td>{badge(p.level)}</td>
                  <td className="text-right">{historyButton(p)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <div>
            <div className="flex flex-wrap gap-x-4 text-sm my-3">
              {Object.keys(columns).map((k) => (
                <div key={k} className="py-2">
                  {heading(k)}
                </div>
              ))}
            </div>
            {rows.map((p) => (
              <article className="person-row" key={p.key}>
                <div>
                  <h3>{p.name}</h3>
                  <p className="mt-0 text-[13px]">
                    {p.role} · {badge(p.level)}
                  </p>
                </div>
                {historyButton(p)}
              </article>
            ))}
          </div>
        )}
      </section>
      <dialog
        ref={dialog}
        aria-labelledby="history-title"
        className="person-history"
        onClose={() => selectPerson(null)}
      >
        {selected && (
          <>
            <div className="history-top">
              <span className="label">Level history</span>
              <button className="accent" onClick={() => dialog.current.close()}>
                Close ×
              </button>
            </div>
            <h2 id="history-title">{selected.name}</h2>
            <p>
              {selected.role} · {badge(selected.level)}
            </p>
            <p className="fine-print">
              On roster since {date(selected.joined)} · Manila time
            </p>
            {selected.history.length ? (
              <>
                <div className="history-label label">
                  By effective date · Manila time
                </div>
                <ol>
                  {selected.history.map(
                    ({ from, to, at, effective, starting }, i) => {
                      const label = starting
                        ? "Starting level"
                        : !from
                          ? "Level assigned"
                          : !to
                            ? "Level cleared"
                            : levels.indexOf(to) > levels.indexOf(from)
                              ? "Moved up"
                              : "Moved down";
                      return (
                        <li key={at + i}>
                          <time dateTime={effective}>{date(effective)}</time>
                          <div className="change-kind">{label}</div>
                          <div>
                            {from || "Unassigned"}{" "}
                            <span aria-hidden="true" className="accent">
                              →
                            </span>
                            <span className="sr-only">to</span>{" "}
                            {to || "Unassigned"}
                          </div>
                        </li>
                      );
                    },
                  )}
                </ol>
              </>
            ) : (
              <p className="empty">No level changes recorded yet.</p>
            )}
            <p className="fine-print">
              Starting levels appear when recorded. Upward moves count only
              changes between assigned levels.
            </p>
          </>
        )}
      </dialog>
    </div>
  );
}
