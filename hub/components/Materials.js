"use client";
import { useState } from "react";
import { Card } from "./ui";

export default function Materials({ materials }) {
  const [q, search] = useState(""),
    [category, filter] = useState("");
  const results = materials.filter(
    (m) =>
      (!category || category === m.category) &&
      (m.title + " " + m.description)
        .toLowerCase()
        .includes(q.trim().toLowerCase()),
  );
  return (
    <>
      <div className="grid sm:grid-cols-[1fr_auto] gap-3 mb-6">
        <input
          type="search"
          placeholder="Search materials"
          aria-label="Search materials"
          value={q}
          onChange={(e) => search(e.target.value)}
        />
        <select
          aria-label="Category"
          value={category}
          onChange={(e) => filter(e.target.value)}
        >
          <option value="">All categories</option>
          {[...new Set(materials.map((m) => m.category))].map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
      </div>
      <div className="resources">
        {results.map((m) => (
          <Card
            key={m.title}
            title={m.title}
            description={m.description}
            meta={m.category}
            link={m.link}
            action={m.link.startsWith("/files/") ? "Download" : "Open"}
            download={m.link.startsWith("/files/")}
          />
        ))}
        {!results.length && <p role="status">No matching materials.</p>}
      </div>
    </>
  );
}
