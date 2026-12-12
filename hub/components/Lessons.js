"use client";
import { useState } from "react";

import { Card, date } from "./ui";
export default function Lessons({ lessons }) {
  const [order, set] = useState(-1);
  return (
    <>
      <select
        className="mb-6"
        aria-label="Lesson order"
        value={order}
        onChange={(e) => set(Number(e.target.value))}
      >
        <option value="-1">Newest first</option>
        <option value="1">Oldest first</option>
      </select>
      <div className="resources">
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
