"use client";

import { useActionState, useState } from "react";
import { saveSeries } from "./series-action";

export function SeriesForm({ children, className }) {
  const [state, action, pending] = useActionState(saveSeries, {});
  return (
    <form action={action} className={className}>
      <fieldset disabled={pending}>{children}</fieldset>
      {pending && <p role="status">Saving series…</p>}
      {state.error && <p role="alert">{state.error}</p>}
    </form>
  );
}

export function SeriesFields({ entry, published = false }) {
  return (
    <div className="series-admin-fields">
      <label>
        Series title
        <input
          name="title"
          required
          maxLength={160}
          defaultValue={entry?.title}
        />
      </label>
      <label>
        Speaker (optional)
        <input
          name="speaker"
          maxLength={120}
          defaultValue={entry?.speaker ?? ""}
        />
      </label>
      <label>
        Description
        <textarea
          name="description"
          rows={2}
          maxLength={280}
          defaultValue={entry?.description}
        />
      </label>
      <label>
        Cover (optional, up to 750 KB)
        <input
          type="file"
          name="cover"
          accept="image/jpeg,image/png,image/webp"
        />
      </label>
      <label>
        Sort order
        <input
          type="number"
          name="sort"
          min={0}
          max={99999}
          defaultValue={entry?.sort_order ?? 0}
        />
      </label>
      <label className="series-checkbox">
        <input
          name="published"
          type="checkbox"
          defaultChecked={entry?.is_published ?? published}
        />{" "}
        Published
      </label>
      <p className="fine">
        A draft series and its items are hidden from viewers. Each item keeps
        its own publication setting.
      </p>
    </div>
  );
}

export function DeleteSeriesForm({ entry }) {
  const [mode, setMode] = useState("keep");
  const [name, setName] = useState("");
  return (
    <SeriesForm>
      <input type="hidden" name="action" value="delete" />
      <input type="hidden" name="id" value={entry.id} />
      <input type="hidden" name="expected" value={entry.updated_at} />
      <fieldset>
        <legend>What should happen to the lessons and materials?</legend>
        <label className="series-checkbox">
          <input
            type="radio"
            name="deleteMode"
            value="keep"
            checked={mode === "keep"}
            onChange={() => setMode("keep")}
          />{" "}
          Keep the lessons as single items
        </label>
        <label className="series-checkbox">
          <input
            type="radio"
            name="deleteMode"
            value="all"
            checked={mode === "all"}
            onChange={() => setMode("all")}
          />{" "}
          Delete the series and all its lessons
        </label>
      </fieldset>
      {mode === "all" && (
        <label>
          Type {entry.title} to confirm
          <input
            name="confirmTitle"
            required
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        </label>
      )}
      {mode === "keep" && !entry.is_published && (
        <p className="fine">Items from this draft series will stay private.</p>
      )}
      <button type="submit" disabled={mode === "all" && name !== entry.title}>
        Delete series
      </button>
    </SeriesForm>
  );
}
