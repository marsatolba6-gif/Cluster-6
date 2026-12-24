"use client";

import { useActionState } from "react";
import Link from "next/link";
import { applyTidyNames } from "./tidy-names-action";

export default function TidyNames({ suggestions }) {
  const [state, action, pending] = useActionState(applyTidyNames, {});
  if (state.count != null)
    return (
      <p role="status">
        {state.count} {state.count === 1 ? "name tidied." : "names tidied."}
      </p>
    );
  if (!suggestions.length) return <p>No names need tidying.</p>;
  return (
    <form action={action} className="roster-form">
      <p>
        Review capitalization and spacing before saving. Both active and
        archived names are included.
      </p>
      <input
        type="hidden"
        name="reviewed"
        value={JSON.stringify(
          suggestions.map(({ id, roster_version }) => ({
            id,
            version: roster_version,
          })),
        )}
      />
      <table className="tidy-name-table">
        <thead>
          <tr>
            <th scope="col">Before</th>
            <th scope="col">After</th>
          </tr>
        </thead>
        <tbody>
          {suggestions.map(({ id, name, cleaned }) => (
            <tr key={id}>
              <td>{name}</td>
              <td>{cleaned}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <label className="content-check">
        <input type="checkbox" required name="confirmed" /> I reviewed these
        changes
      </label>
      <div className="roster-actions">
        <Link href="/admin/roster">Cancel</Link>
        <button type="submit" disabled={pending}>
          {pending ? "Saving…" : "Apply name changes"}
        </button>
      </div>
      {state.error && <p role="alert">{state.error}</p>}
    </form>
  );
}
