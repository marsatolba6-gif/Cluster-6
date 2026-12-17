import "server-only";
import { demoEnabled } from "./demo.mjs";
import { viewerDatabase, fixture } from "./content";
export const tables = {
  people: "Roster",
  level_history: "Level history",
  announcements: "Announcements",
  events: "Events",
  lessons: "Lessons",
  materials: "Materials",
  photos: "Photos",
  audit_log: "Activity",
};
export const needs = {
  people: "Active people without a level",
  events: "Upcoming events without a location",
  lessons: "Lessons without a link or file",
  materials: "Materials without a category",
  announcements: "Unpublished announcements",
};
export async function overview(user) {
  if (!["Admin", "Editor"].includes(user?.role)) throw Error("Forbidden");
  if (!demoEnabled()) {
    const { data, error } = await (await viewerDatabase()).rpc("hub_overview");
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
      lessons:
        d.lessons?.filter((l) => !l.link_url && !l.storage_path).length || 0,
      materials: d.materials?.filter((m) => !m.category?.trim()).length || 0,
      announcements:
        d.announcements?.filter((a) => a.is_published === false).length || 0,
    },
  };
}
