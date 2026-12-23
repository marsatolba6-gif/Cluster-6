"use client";

import { useActionState } from "react";
import { date } from "../../../components/ui";
import { saveBaseline } from "./baseline-action";

export default function BaselineForm({ baseline, candidate, today }) {
  const [result, action, pending] = useActionState(saveBaseline, {});
  const importDate = baseline?.import_date ?? candidate?.import_date;
  const count = baseline?.headcount ?? candidate?.headcount ?? 0;
  if (!count) return <p>No roster entries fall within this cutoff.</p>;
  return (
    <form action={action} className="roster-form">
      <p>
        First import:{" "}
        <strong>
          {count} {count === 1 ? "person" : "people"}
        </strong>{" "}
        entered through {date(importDate)}, Manila time.
      </p>
      <p>
        This group becomes the starting point in Growth over time. Its members
        are excluded from New people totals. You can edit their individual
        roster dates separately.
      </p>
      <input type="hidden" name="import" value={importDate} />
      <input type="hidden" name="count" value={count} />
      <label>
        Baseline date
        <input
          required
          type="date"
          name="date"
          max={today}
          defaultValue={baseline?.baseline_date ?? importDate}
        />
      </label>
      {result.error && <p role="alert">{result.error}</p>}
      <div className="admin-actions">
        <a href="/admin/roster">Cancel</a>
        <button className="send" disabled={pending}>
          {pending
            ? "Saving…"
            : baseline
              ? "Save baseline date"
              : "Set roster baseline"}
        </button>
      </div>
    </form>
  );
}
