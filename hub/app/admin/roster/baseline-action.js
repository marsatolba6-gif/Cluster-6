"use server";

import { redirect } from "next/navigation";
import { identity } from "../../../lib/admin";
import { viewerDatabase } from "../../../lib/content";
import { demoEnabled } from "../../../lib/demo.mjs";
import { expirePublicData } from "../../../lib/public-cache";

export async function saveBaseline(_, form) {
  if (demoEnabled() || (await identity())?.role !== "Admin")
    return { error: "Admin access required." };
  const p_date = form.get("date");
  const p_import = form.get("import");
  const p_count = Number(form.get("count"));
  const validDate = (value) =>
    typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value);
  if (
    !validDate(p_date) ||
    !validDate(p_import) ||
    !Number.isSafeInteger(p_count) ||
    p_count <= 0
  )
    return { error: "Choose a baseline date and review the first import." };
  const { error } = await viewerDatabase().rpc("hub_set_roster_baseline", {
    p_date,
    p_import,
    p_count,
  });
  if (error)
    return {
      error:
        error.code === "P0001"
          ? error.message
          : "Could not save the baseline. Check the date and try again.",
    };
  expirePublicData();
  redirect("/admin/roster?saved=1");
}
