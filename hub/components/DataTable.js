"use client";
import { useState } from "react";

const roles = ["Leader", "Disciple"];
const columns = { name: "Name", role: "Role", level: "Leadership level" };
export default function DataTable({ people, levels }) {
  const hasLevels = people.some((p) => p.level);
  const [query, search] = useState(""),
    [role, setRole] = useState(""),
    [level, setLevel] = useState(""),
    [[key, direction], sort] = useState(["name", 1]);
  // Sort levels by progression, with unassigned people last in ascending order.
  const rank = (l) => (l ? levels.indexOf(l) : levels.length);
  const rows = people
    .filter(
      (p) =>
        p.name.toLowerCase().includes(query.trim().toLowerCase()) &&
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
      <button onClick={() => sort([k, key === k ? -direction : 1])}>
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
        <p role="status">
          {rows.length
            ? rows.length + " of " + people.length + " people"
            : people.length
              ? "No matching people."
              : "No active roster has been posted yet."}
        </p>
        <table className="hidden md:table w-full mt-4 text-left">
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
            </tr>
          </thead>
          <tbody>
            {rows.map((p, i) => (
              <tr key={i} className="border-t border-[#303030]">
                <td className="py-3">{p.name}</td>
                <td>{p.role}</td>
                <td>{badge(p.level)}</td>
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
          {rows.map((p, i) => (
            <article className="border-t border-[#303030] py-3" key={i}>
              <h3>{p.name}</h3>
              <p className="mt-0 text-[13px]">
                {p.role} · {badge(p.level)}
              </p>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}
