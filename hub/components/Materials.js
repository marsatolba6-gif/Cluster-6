"use client";
import { Card } from "./ui";
import LibraryTools from "./LibraryTools";

export default function Materials({ materials }) {
  const categories = [
    ...new Set(materials.map((m) => m.category).filter(Boolean)),
  ].sort();
  return (
    <LibraryTools
      name="materials"
      items={materials}
      fields={(m) => [m.title, m.description, m.category]}
      filter="Category"
      options={[["", "All categories"], ...categories.map((c) => [c, c])]}
      match={(m) => m.category}
    >
      {(rows) =>
        rows.map((m) => {
          const download = m.link.startsWith("/files/");
          return (
            <Card
              key={m.id}
              id={"material-" + m.id}
              title={m.title}
              description={m.description}
              meta={m.category}
              link={m.link}
              action={download ? "Download" : "Open"}
              download={download}
            />
          );
        })
      }
    </LibraryTools>
  );
}
