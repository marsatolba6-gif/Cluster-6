"use client";
import { useState } from "react";
import lessons from "../../data/lessons";
import { Card, SectionHero, date } from "../../components/ui";
export default function Lessons() {
  const [order, set] = useState(-1);
  return (
    <>
      <SectionHero>Lessons</SectionHero>
      <select
        className="mb-6"
        aria-label="Lesson order"
        value={order}
        onChange={(e) => set(Number(e.target.value))}
      >
        <option value="-1">Newest first</option>
        <option value="1">Oldest first</option>
      </select>
      <div className="grid md:grid-cols-3 gap-4">
        {[...lessons]
          .sort((a, b) => order * a.date.localeCompare(b.date))
          .map((l) => (
            <Card key={l.title}>
              <small className="accent">
                {date(l.date)} · {l.speaker}
              </small>
              <h2 className="mt-3">{l.title}</h2>
              <p>{l.summary}</p>
              <a className="action" href={l.link}>
                Open lesson<span className="sr-only"> {l.title}</span>
              </a>
            </Card>
          ))}
      </div>
    </>
  );
}
