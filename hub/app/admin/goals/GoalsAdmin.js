import { getGoals } from "../../../lib/goals";
import { goalScopes, isGoalYear } from "../../../lib/goal-config.mjs";
import { manilaDay } from "../../../lib/roster-input.mjs";
import { demoEnabled } from "../../../lib/demo.mjs";
import GoalForm from "./GoalForm";
import "./goals-admin.css";

export default async function GoalsAdmin({ query }) {
  const selected =
    typeof query.year === "string" && isGoalYear(query.year)
      ? query.year
      : manilaDay().slice(0, 4);
  if (demoEnabled())
    return (
      <>
        <h1>Yearly goals</h1>
        <p>Goal editing is unavailable in demo mode.</p>
      </>
    );
  const goals = (await getGoals()).filter(
    (goal) => goal.year === Number(selected),
  );
  const byScope = new Map(goals.map((goal) => [goal.scope, goal.target]));
  return (
    <>
      <h1>Yearly goals</h1>
      <p>
        Set targets for the Growth Ladder. Clear a target and save to remove it.
      </p>
      <form className="goal-year" action="/admin/goals">
        <label htmlFor="goal-year">Reporting year</label>
        <input
          id="goal-year"
          name="year"
          type="number"
          required
          min="1900"
          max="2100"
          defaultValue={selected}
        />
        <button type="submit">Open year</button>
      </form>
      <section aria-label={"Targets for " + selected}>
        {goalScopes.map((scope) => (
          <GoalForm
            key={selected + scope}
            year={selected}
            scope={scope}
            target={byScope.get(scope)}
          />
        ))}
      </section>
    </>
  );
}
