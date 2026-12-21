"use client";
import { useActionState, useState } from "react";
import { saveGoal } from "./actions";

export default function GoalForm({ year, scope, target }) {
  const [state, action, busy] = useActionState(saveGoal, {});
  const [value, setValue] = useState(String(target ?? ""));
  const id = "goal-" + scope.toLowerCase();
  return (
    <form className="goal-form" action={action}>
      <input type="hidden" name="year" value={year} />
      <input type="hidden" name="scope" value={scope} />
      <label htmlFor={id}>{scope}</label>
      <input
        id={id}
        name="target"
        type="number"
        inputMode="numeric"
        min="1"
        max="100000"
        step="1"
        value={value}
        onChange={(event) => setValue(event.target.value)}
        placeholder="No target"
      />
      <button
        type="submit"
        aria-label={"Save " + scope + " target"}
        disabled={busy}
      >
        {busy ? "Saving…" : "Save"}
      </button>
      {state.message && <p role="status">{state.message}</p>}
      {state.error && <p role="alert">{state.error}</p>}
    </form>
  );
}
