"use client";

import { useActionState, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { tidyLessonTitle } from "../../../lib/tidy-lesson-title.mjs";
import { FolderDialog } from "./Folders";
import { tidySeriesTitles } from "./series-action";

export default function TidyTitles({ series, lessons }) {
  const router = useRouter();
  const [state, action, pending] = useActionState(tidySeriesTitles, {});
  const [rows, setRows] = useState(() =>
    lessons.map((item, index) => ({
      id: item.id,
      version: item.content_version,
      original: item.title,
      ...tidyLessonTitle(item.title, series.title, index + 1),
    })),
  );
  useEffect(() => {
    if (state.changed != null) router.refresh();
  }, [state.changed, router]);
  const hasChanges = rows.some((row) => row.title.trim() !== row.original);
  return (
    <FolderDialog trigger="Tidy titles" title="Tidy lesson titles">
      <form action={action}>
        <p className="fine">
          Check the suggested titles and edit any you want to change.
        </p>
        <input type="hidden" name="series" value={series.id} />
        <input type="hidden" name="expected" value={series.updated_at} />
        <input
          type="hidden"
          name="rows"
          value={JSON.stringify(
            rows.map(({ id, title, version }) => ({ id, title, version })),
          )}
        />
        <fieldset disabled={pending || state.changed != null}>
          <table className="folder-tidy-table">
            <thead>
              <tr>
                <th scope="col">Before</th>
                <th scope="col">After</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row, index) => (
                <tr key={row.id}>
                  <td>{row.original}</td>
                  <td>
                    <input
                      aria-label={"New title for lesson " + (index + 1)}
                      value={row.title}
                      required
                      maxLength={180}
                      onChange={(event) =>
                        setRows((previous) =>
                          previous.map((entry, i) =>
                            i === index
                              ? { ...entry, title: event.target.value }
                              : entry,
                          ),
                        )
                      }
                    />
                    {row.needsTitle &&
                      row.title === "Lesson " + (index + 1) && (
                        <span className="folder-meta">Needs a title</span>
                      )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <button
            type="submit"
            className="folder-primary"
            disabled={!hasChanges || rows.some((row) => !row.title.trim())}
          >
            {pending ? "Applying…" : "Apply"}
          </button>
        </fieldset>
        {state.error && <p role="alert">{state.error}</p>}
        {state.changed != null && (
          <p role="status">
            {state.changed}{" "}
            {state.changed === 1 ? "title updated." : "titles updated."}
          </p>
        )}
      </form>
    </FolderDialog>
  );
}
