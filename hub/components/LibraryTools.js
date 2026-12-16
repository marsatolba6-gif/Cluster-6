"use client";
import { Search } from "lucide-react";
import { useState } from "react";

const normalize = (value) =>
  value
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .trim()
    .replace(/\s+/g, " ");

export default function LibraryTools({
  name,
  items,
  fields,
  filter,
  options,
  match,
  children,
}) {
  const [query, setQuery] = useState("");
  const [choice, setChoice] = useState("");
  const term = normalize(query);
  const visible = items.filter(
    (item) =>
      (!choice || !match || match(item) === choice) &&
      normalize(fields(item).join(" ")).includes(term),
  );
  const active = query || choice;
  return (
    <>
      <div className="library-tools" role="search" aria-label={name}>
        <label>
          <Search size={17} aria-hidden="true" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={"Search " + name}
            aria-label={"Search " + name}
          />
        </label>
        <select
          aria-label={filter}
          value={choice}
          onChange={(e) => setChoice(e.target.value)}
        >
          {options.map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </div>
      <div className="library-results">
        <small role="status">
          {!visible.length
            ? "No matches found."
            : active
              ? `Showing ${visible.length} of ${items.length} ${name}`
              : "All " + name}
        </small>
        {active && (
          <button
            className="action"
            onClick={() => {
              setQuery("");
              setChoice("");
            }}
          >
            Clear filters
          </button>
        )}
      </div>
      {visible.length > 0 && children(visible, choice)}
    </>
  );
}
