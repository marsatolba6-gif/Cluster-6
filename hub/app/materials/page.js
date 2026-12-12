"use client";
import { useState } from "react";
import { Card, SectionHero } from "../../components/ui";
import materials from "../../data/materials";
export default function Materials() {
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
      <SectionHero>Materials</SectionHero>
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
      <div className="grid md:grid-cols-3 gap-4">
        {results.map((m) => (
          <Card key={m.title}>
            <small className="accent">{m.category}</small>
            <h2 className="mt-3">{m.title}</h2>
            <p>{m.description}</p>
            <a
              className="action"
              href={m.link}
              download={m.link.startsWith("/files/")}
            >
              {m.link.startsWith("/files/") ? "Download" : "Open resource"}
              <span className="sr-only"> {m.title}</span>
            </a>
          </Card>
        ))}
        {!results.length && <Card>No matching materials.</Card>}
      </div>
    </>
  );
}
