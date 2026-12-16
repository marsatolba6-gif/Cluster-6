"use client";
import { useState, useRef, useEffect } from "react";

const roles = ["Leader", "Disciple"];
const columns = { name: "Name", role: "Role", level: "Leadership level" };
export default function DataTable({ people, levels }) {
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
  const hasLevels = people.some((p) => p.level);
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
      <span
        className={l === "Multiplying Leader" ? "accent" : "text-[#C1C3CA]"}
      >
        {l || "Unassigned"}
      </span>
    );
  }
  return (
    <div className="roster grid gap-9">
      <section>
        <div className="stats">
          {["Total people", ...roles].map((r, i) => (
            <div key={r}>
              <small>{i ? r + "s" : r}</small>
              <strong className="block text-3xl">
                {!people.length
                  ? "—"
                  : i
                    ? people.filter((p) => p.role === r).length
                    : people.length}
              </strong>
            </div>
          ))}
        </div>
        {!people.length && <p>Not yet reported</p>}
        <h2 className="mt-9">Leadership levels</h2>
        {levels.map((l) => {
          const count = people.filter((p) => p.level === l).length;
          return (
            <div
              key={l}
              className={
                "grid grid-cols-[9rem_1fr_2rem] gap-2 items-center text-sm py-1 " +
                (l === "Multiplying Leader" ? "accent" : "")
              }
            >
              {l}
              <div className="h-1 bg-[#242424]">
                <div
                  className="rounded h-full"
                  style={{
                    width: (100 * count) / (people.length || 1) + "%",
                    background:
                      l === "Multiplying Leader"
                        ? "var(--accent)"
                        : "var(--primary)",
                  }}
                />
              </div>
              <span className="text-right">{hasLevels ? count : "—"}</span>
            </div>
          );
        })}
        {!hasLevels && <p>Not yet reported</p>}
        {people.length > 0 && (
          <small>Unassigned · {people.filter((p) => !p.level).length}</small>
        )}
      </section>
      <section>
        <h2>Leadership roster</h2>
        <p className="roster-note">
          Search active records or open History to see level changes. Totals
          above cover the full active roster.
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
            {rows.length
              ? rows.length + " of " + people.length + " people"
              : people.length
                ? "No matching people."
                : "No active roster has been posted yet."}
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
        <table
          aria-label="Active leadership roster"
          className="hidden md:table w-full mt-4 text-left"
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
        <div className="md:hidden">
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
              Record added {selected.added} · Manila time
            </p>
            {selected.history.length ? (
              <>
                <div className="history-label label">
                  Newest first · Manila time
                </div>
                <ol>
                  {selected.history.map(({ from, to, at, when }, i) => {
                    const label = !from
                      ? "Level assigned"
                      : !to
                        ? "Level cleared"
                        : levels.indexOf(to + " Leader") >
                            levels.indexOf(from + " Leader")
                          ? "Moved up"
                          : "Moved down";
                    return (
                      <li key={at + i}>
                        <time dateTime={at}>{when}</time>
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
                  })}
                </ol>
              </>
            ) : (
              <p className="empty">No level changes recorded yet.</p>
            )}
            <p className="fine-print">
              History starts with the first saved change. The level set when a
              record is created is excluded.
            </p>
          </>
        )}
      </dialog>
    </div>
  );
}
