import "server-only";
import { viewerDatabase } from "./content";
import { demoEnabled } from "./demo.mjs";

export const activityTables = {
  people: "Roster",
  level_history: "Level history",
  announcements: "Archived posts",
  events: "Gatherings",
  goals: "Goals",
  lessons: "Lessons",
  materials: "Materials",
  library_items: "Library",
  series: "Library series",
  photos: "Photos",
  quarter_snapshots: "Quarter snapshots",
};

export const qualityChecks = [
  [
    "duplicate_names",
    "Names repeated across roster records",
    "roster?status=all",
  ],
  ["missing_event_location", "Gatherings without a place", "events"],
  ["missing_lesson_leader", "Lessons without a leader", "lessons"],
  ["missing_material_category", "Materials without a category", "materials"],
  ["missing_photo_caption", "Photos without a caption", "photos"],
  ["future_photos", "Photos with a future date taken", "photos"],
  [
    "future_level_changes",
    "Level changes with a future effective date",
    "roster?status=all",
  ],
  [
    "future_roster_creation",
    "Roster records with a future creation date",
    "roster?status=all",
  ],
  ["inverted_events", "Gatherings ending at or before their start", "events"],
];

export function canUseSafety(user) {
  return user?.role === "Admin" && !demoEnabled();
}

function migrationPending(error) {
  return ["PGRST202", "PGRST205", "42P01", "42883"].includes(error?.code);
}

export async function quality() {
  if (demoEnabled()) return null;
  const { data, error } = await (await viewerDatabase()).rpc("hub_quality");
  if (migrationPending(error)) return null;
  if (error) throw Error("Cannot read data quality checks.");
  return data;
}

export async function activity(user, { table, person, actor, page }) {
  if (!canUseSafety(user)) return null;
  const { data, error } = await (
    await viewerDatabase()
  ).rpc("hub_activity", {
    p_table: table || null,
    p_person: person || null,
    p_actor: actor || null,
    p_offset: (page - 1) * 30,
  });
  if (migrationPending(error)) return null;
  if (error) throw Error("Cannot read activity.");
  return data;
}

export async function snapshots(user) {
  if (!canUseSafety(user)) return null;
  const { data, error } = await (
    await viewerDatabase()
  )
    .from("quarter_snapshots")
    .select("id,year,quarter,captured_at,captured_by,active_total,counts")
    .order("captured_at", { ascending: false })
    .order("id")
    .limit(20);
  if (migrationPending(error)) return null;
  if (error) throw Error("Cannot read quarter snapshots.");
  return data;
}

export async function capture(user) {
  if (!canUseSafety(user))
    return { status: 403, message: "Admin access is required." };
  const { data, error } = await (
    await viewerDatabase()
  ).rpc("hub_capture_quarter", { p_actor: user.email });
  if (migrationPending(error))
    return {
      status: 503,
      message: "Run 06-data-safety.sql before saving a snapshot.",
    };
  if (error)
    return {
      status: 503,
      message:
        "Could not save the snapshot. Reload to check whether it was saved before retrying.",
    };
  return { status: 200, snapshot: data };
}
