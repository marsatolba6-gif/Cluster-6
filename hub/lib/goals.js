import "server-only";
import { cache } from "react";
import { publicDatabase } from "./content";
import { demoEnabled } from "./demo.mjs";
import { goalsEnabled } from "./goal-config.mjs";

export const getGoals = cache(async () => {
  if (!goalsEnabled() || demoEnabled()) return [];
  const db = await publicDatabase();
  const result = [];
  for (let start = 0; ; start += 500) {
    const { data, error } = await db
      .from("goals")
      .select("year,scope,target")
      .order("id")
      .range(start, start + 499);
    if (error) throw Error("Could not read yearly goals.");
    result.push(...data);
    if (data.length < 500) return result;
  }
});
