"use server";

import { identity } from "../../../lib/admin";
import { viewerDatabase } from "../../../lib/content";
import { demoEnabled } from "../../../lib/demo.mjs";
import { uuid } from "../../../lib/library-config.mjs";
import { tidyPersonName } from "../../../lib/person-name.mjs";
import { expirePublicData } from "../../../lib/public-cache";
import { rosterRows } from "../../../lib/roster";

export async function applyTidyNames(_, form) {
  const user = await identity();
  if (user?.role !== "Admin" || demoEnabled())
    return { error: "Admin access required." };
  if (form.get("confirmed") !== "on")
    return { error: "Confirm the reviewed changes." };
  try {
    const reviewed = JSON.parse(form.get("reviewed"));
    if (
      !Array.isArray(reviewed) ||
      !reviewed.length ||
      reviewed.length > 2000 ||
      reviewed.some(
        (row) => !uuid.test(row?.id || "") || !uuid.test(row?.version || ""),
      )
    )
      return { error: "Reload and review the names again." };
    const people = new Map(
      (await rosterRows({ status: "all" })).map((row) => [row.id, row]),
    );
    const changes = [];
    for (const row of reviewed) {
      const person = people.get(row.id);
      if (!person || person.roster_version !== row.version)
        return {
          error: "The roster changed. Reload and review the names again.",
        };
      const name = tidyPersonName(person.name);
      if (name !== person.name) changes.push({ ...row, name });
    }
    if (!changes.length) return { count: 0 };
    const { data, error } = await viewerDatabase().rpc(
      "hub_tidy_people_names",
      { p_actor: user.email, p_rows: changes },
    );
    if (error)
      return {
        error:
          error.code === "P0001"
            ? error.message
            : "Could not save these names.",
      };
    expirePublicData();
    return { count: data };
  } catch {
    return {
      error: "Could not save these names. Reload and review the names again.",
    };
  }
}
