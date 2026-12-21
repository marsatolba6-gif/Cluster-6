"use server";
import { expirePublicData } from "../../../lib/public-cache";

import { revalidatePath } from "next/cache";
import { identity } from "../../../lib/admin";
import { viewerDatabase } from "../../../lib/content";
import { demoEnabled } from "../../../lib/demo.mjs";
import {
  goalScopes,
  goalsEnabled,
  isGoalYear,
} from "../../../lib/goal-config.mjs";

export async function saveGoal(_state, form) {
  const user = await identity();
  if (user?.role !== "Admin" || !goalsEnabled() || demoEnabled())
    return { error: "Only an Admin can change goals." };
  const year = form.get("year");
  const scope = form.get("scope");
  const input = form.get("target");
  if (
    typeof year !== "string" ||
    !isGoalYear(year) ||
    !goalScopes.includes(scope) ||
    typeof input !== "string" ||
    (input !== "" &&
      (!/^\d{1,6}$/.test(input) || Number(input) < 1 || Number(input) > 100000))
  )
    return {
      error:
        "Enter a whole-number target from 1 to 100,000, or leave it blank to remove the target.",
    };
  const db = await viewerDatabase();
  const { error } = await db.rpc("hub_save_goal", {
    p_year: Number(year),
    p_scope: scope,
    p_target: input === "" ? null : Number(input),
    p_actor: user.email,
  });
  if (error) return { error: "Could not save the target. Try again." };
  expirePublicData();
  revalidatePath("/admin/goals");
  revalidatePath("/");
  revalidatePath("/data");
  return { message: input === "" ? "Target cleared." : "Target saved." };
}
