import "server-only";
import { demoEnabled } from "./demo.mjs";
import { viewerDatabase, fixture } from "./content";
export const tables = {
  people: "Roster",
  level_history: "Level history",
  events: "Gatherings",
  photos: "Photos",
  audit_log: "Activity",
};
export const needs = {
  people: "Active people without a level",
  events: "Upcoming gatherings without a place",
};
export async function overview(user) {
  if (!["Admin", "Editor"].includes(user?.role)) throw Error("Forbidden");
  if (!demoEnabled()) {
    const db = await viewerDatabase();
    const { data, error } = await db.rpc("hub_overview");
    if (error) throw Error("Admin overview unavailable");
    return data;
  }
  const d = await fixture();
  const stats = Object.fromEntries(
    Object.keys(tables).map((key) => {
      const list = d[key] || [];
      return [
        key,
        {
          count: list.length,
          last: list
            .map((x) => x.created_at || x.changed_at)
            .filter(Boolean)
            .sort()
            .at(-1),
        },
      ];
    }),
  );
  return {
    stats,
    needs: {
      people: d.people?.filter((p) => p.is_active && !p.level).length || 0,
      events:
        d.events?.filter(
          (e) =>
            !e.location?.trim() &&
            Date.parse(e.date + "T" + e.start_time + "+08:00") >= Date.now(),
        ).length || 0,
    },
  };
}
