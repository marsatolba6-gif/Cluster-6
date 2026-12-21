import { levels } from "./roster-input.mjs";

export const rosterGoalScopes = ["Leaders", "Disciples", "Total"];
export const goalScopes = [...levels, ...rosterGoalScopes];

export function goalsEnabled() {
  const override = process.env.HUB_YEARLY_GOALS;
  if (override !== undefined) return override === "true";
  return (
    process.env.VERCEL_ENV === "production" &&
    process.env.SUPABASE_URL?.replace(/\/$/, "") ===
      "https://zmwxawjnlyvqkafaehud.supabase.co"
  );
}

export function isGoalYear(value) {
  return (
    /^\d{4}$/.test(value) && Number(value) >= 1900 && Number(value) <= 2100
  );
}
