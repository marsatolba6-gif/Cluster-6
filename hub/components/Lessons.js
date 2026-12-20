"use client";
import { Card, date } from "./ui";
import LibraryTools from "./LibraryTools";

export default function Lessons({ lessons }) {
  return (
    <LibraryTools
      name="lessons"
      items={lessons}
      fields={(l) => [l.title, l.speaker, l.summary, date(l.date)]}
      filter="Lesson order"
      options={[
        ["", "Newest first"],
        ["oldest", "Oldest first"],
      ]}
    >
      {(rows, order) =>
        rows
          .sort(
            (a, b) =>
              (order === "oldest" ? 1 : -1) * a.date.localeCompare(b.date),
          )
          .map((l) => (
            <Card
              key={l.id}
              id={"lesson-" + l.id}
              title={l.title}
              description={l.summary}
              meta={[date(l.date), l.speaker].filter(Boolean).join(" · ")}
              link={l.link}
              action="Open"
            />
          ))
      }
    </LibraryTools>
  );
}
