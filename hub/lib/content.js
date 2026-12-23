import { seriesHref } from "./series.mjs";
import "server-only";
import { readFile } from "node:fs/promises";
import { demoEnabled } from "./demo.mjs";
import { createClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { createHmac, timingSafeEqual } from "node:crypto";
import { cache } from "react";

import { rosterSince, manilaDay } from "./roster-input.mjs";
import {
  libraryEnabled,
  libraryLink,
  libraryPreview,
  libraryRecordHref,
} from "./library-config.mjs";
import { photoVariantsEnabled } from "./photo-config.mjs";
import { publicDataTag } from "./public-cache";

export const hasViewerSession = cache(async () => {
  const password = process.env.HUB_PASSWORD;
  const token = (await cookies()).get("hub_access")?.value || "";
  if (!password || !/^\d+\.[a-f0-9]{64}$/.test(token)) return false;
  const [expiry, signature] = token.split(".");
  if (Number(expiry) <= Date.now()) return false;
  const expected = createHmac("sha256", password)
    .update("hub:" + expiry)
    .digest();
  return timingSafeEqual(expected, Buffer.from(signature, "hex"));
});

// The proxy guards incoming viewer requests. Admin and file operations use
// the uncached client and keep their own resource-level permission checks.
function database(cachePublicReads) {
  const url = process.env.SUPABASE_URL;
  const key =
    process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw Error("Missing server-side Supabase configuration.");
  return createClient(url, key, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
    global: {
      fetch: (input, init) =>
        fetch(
          input,
          cachePublicReads
            ? { ...init, next: { revalidate: 60, tags: [publicDataTag] } }
            : { ...init, cache: "no-store" },
        ),
    },
  });
}

export const viewerDatabase = cache(() => database(false));
export const publicDatabase = cache(() => database(true));

// Demo rows are already sorted, published and active. Resolve the same
// column aliases as the database. Never fall back to live data after a wipe.
export const fixture = cache(async () => {
  try {
    return JSON.parse(await readFile(process.cwd() + "/.demo.json", "utf8"));
  } catch (error) {
    if (error.code === "ENOENT") return {};
    throw error;
  }
});
async function demoRows(table, fields) {
  const data = await fixture();
  return (data[table] || []).map((row) =>
    Object.fromEntries(
      fields.split(",").map((field) => {
        const [key, source = key] = field.split(":");
        return [key, row[source] ?? row[key]];
      }),
    ),
  );
}

// The query builder is created afresh for each page. Keep a stable ID tie-breaker.
async function rows(
  table,
  fields,
  configure = (q) => q,
  { legacyFields, fresh } = {},
) {
  if (demoEnabled())
    return fields === "*"
      ? ((await fixture())[table] ?? [])
      : demoRows(table, fields);
  const db = fresh ? viewerDatabase() : publicDatabase();
  const result = [];
  for (;;) {
    const { data, error } = await configure(db.from(table).select(fields))
      .order("id")
      .range(result.length, result.length + 499);
    if (error?.code === "42703" && legacyFields)
      return rows(table, legacyFields, configure, { fresh });
    if (error || !data)
      throw Error(
        "Cannot read " + table + " (" + (error?.code || "unavailable") + ").",
      );
    result.push(...data);
    if (data.length < 500) return result;
  }
}
export async function getEvents() {
  const legacyFields = "id,title,date,start_time,ends_at,location,description";
  const events = await rows(
    "events",
    legacyFields + ",gathering_status,gathering_kind,attendance,status_reason",
    (q) => q.order("date").order("start_time"),
    { legacyFields },
  );
  return events.map((e) => {
    const start = e.date + "T" + e.start_time + "+08:00";
    // Keep pre-migration rows readable and preserve their unreported outcomes.
    const {
      id,
      title,
      date,
      location,
      description,
      gathering_status,
      gathering_kind,
      attendance,
      status_reason,
    } = e;
    return {
      id,
      title,
      date,
      location,
      description,
      gathering_status: gathering_status ?? "scheduled",
      gathering_kind: gathering_kind ?? "event",
      attendance: attendance ?? null,
      status_reason,
      start,
      end: e.ends_at || start,
    };
  });
}
const useUnifiedLibrary = () => libraryEnabled() && !demoEnabled();

const libraryRows = cache(async () => {
  if (useUnifiedLibrary())
    return rows(
      "library_public_items",
      "id,kind,title,description,category,item_date,speaker,source_type,source_url,storage_path,preview_path,thumb_path,mime_type,file_size_bytes,page_count,is_pinned,created_at,series_id,series_order",
      (q) =>
        q
          .eq("is_published", true)
          .is("deleted_at", null)
          .order("is_pinned", { ascending: false })
          .order("item_date", { ascending: false }),
    );

  const [lessons, materials] = await Promise.all([
    rows(
      "lessons",
      "id,title,item_date:lesson_date,speaker:leader_name,description:summary,source_url:link_url,storage_path,created_at",
    ),
    rows(
      "materials",
      "id,title,description,category,source_url:url,storage_path,created_at",
    ),
  ]);
  return [
    ...lessons.map((row) => ({ ...row, kind: "lesson" })),
    ...materials.map((row) => ({
      ...row,
      kind: "material",
      item_date: manilaDay(row.created_at),
    })),
  ].map((row) => ({
    ...row,
    source_type: row.storage_path
      ? "upload"
      : libraryLink(row.source_url)?.type || "link",
  }));
});

export const getPublicSeries = cache(async () => {
  if (!useUnifiedLibrary()) return [];
  return (
    await rows(
      "series",
      "id,title,slug,description,speaker,cover_path,sort_order",
      (q) => q.eq("is_published", true).order("sort_order").order("title"),
    )
  ).map(({ cover_path, ...entry }) => ({
    ...entry,
    cover: cover_path ? seriesHref(entry.slug) + "/cover" : null,
  }));
});

export async function getPublicLibraryItems() {
  const unified = useUnifiedLibrary();
  return (await libraryRows()).map((row) => {
    const link = libraryLink(row.source_url);
    const preview = libraryPreview(row);
    const base = "/library/file/" + encodeURIComponent(row.id) + "/";
    return {
      id: row.id,
      kind: row.kind,
      seriesId: row.series_id,
      seriesOrder: row.series_order,
      title: row.title,
      description: row.description,
      category: row.category,
      itemDate: row.item_date,
      speaker: row.speaker,
      source: row.source_type,
      mime: row.mime_type,
      pages: row.page_count,
      bytes: row.file_size_bytes,
      pinned: row.is_pinned,
      thumbnail: unified && row.thumb_path ? base + "thumbnail" : null,
      previewUrl: unified && preview ? base + "preview" : null,
      previewFrame: !unified && preview?.mode === "frame" ? preview.url : null,
      download: row.storage_path
        ? unified
          ? base + "download"
          : "/files/" + row.kind + "s/" + encodeURIComponent(row.id)
        : null,
      external: link?.url,
    };
  });
}

export async function getPhotoCount() {
  if (demoEnabled()) return (await fixture()).photos?.length || 0;
  const db = publicDatabase();
  const { count, error } = await db
    .from("photos")
    .select("id", { head: true, count: "exact" });
  if (error) throw Error("Cannot count photos.");
  return count;
}
export async function getPhotos() {
  const variants = photoVariantsEnabled() && !demoEnabled();
  const [photos, events] = await Promise.all([
    rows(
      "photos",
      "id,event_title,caption,alt_text,taken_on,sort_order" +
        (variants ? ",event_id,is_cover" : ""),
      (q) => q.order("sort_order").order("created_at"),
    ),
    variants ? rows("events", "id,title,date") : [],
  ]);
  const byEvent = new Map(events.map((event) => [event.id, event]));
  return photos.map((photo) => {
    const event = byEvent.get(photo.event_id);
    const title = event?.title || photo.event_title;
    const albumDate = event?.date || photo.taken_on;
    const base = "/files/photos/" + photo.id;
    return {
      id: photo.id,
      key: event
        ? "event:" + event.id
        : JSON.stringify([title.trim().toLowerCase(), albumDate || null]),
      album: title,
      albumDate,
      caption: photo.caption,
      alt: photo.alt_text || photo.caption || "Photo from " + title,
      takenOn: photo.taken_on,
      cover: photo.is_cover,
      thumb: variants ? base + "?view=thumb" : base,
      medium: variants ? base + "?view=medium" : base,
      download: variants ? base + "?view=download" : base,
    };
  });
}
export { levels } from "./roster-input.mjs";
function reportingPeople(fields, configure) {
  return rows("people", fields + ",on_roster_since", configure, {
    legacyFields: fields,
  });
}

function reportingHistory(fields, configure) {
  return rows("level_history", fields + ",is_starting_level", configure, {
    legacyFields: fields,
  });
}

export async function getPeople() {
  const [people, changes] = await Promise.all([
    reportingPeople("id,name,role,level,created_at", (q) =>
      q.eq("is_active", true).order("name"),
    ),
    reportingHistory(
      "person_id,from_level,to_level,changed_at,effective_date",
      (q) => q.order("changed_at", { ascending: false }),
    ),
  ]);
  if (!people.length) return [];
  const byId = new Map(people.map((person) => [person.id, []]));
  changes.sort((a, b) =>
    (b.effective_date || manilaDay(b.changed_at)).localeCompare(
      a.effective_date || manilaDay(a.changed_at),
    ),
  );
  for (const change of changes) {
    byId.get(change.person_id)?.push({
      from: change.from_level,
      to: change.to_level,
      at: change.changed_at,
      effective: change.effective_date || manilaDay(change.changed_at),
      starting: change.is_starting_level === true,
    });
  }
  return people.map((person, index) => ({
    key: index,
    name: person.name,
    role: person.role,
    level: person.level ?? "",
    joined: rosterSince(person),
    history: byId.get(person.id),
  }));
}

// Reporting uses dates and levels from active and archived records, with names omitted.
export const getRosterReportInputs = cache(async () => {
  const [people, history] = await Promise.all([
    reportingPeople("id,role,level,created_at,is_active"),
    rows(
      "level_history",
      "person_id,from_level,to_level,changed_at,effective_date",
    ),
  ]);
  return {
    people: people.map(
      ({ id, role, level, created_at, is_active, on_roster_since }) => ({
        id,
        role,
        level,
        created_at,
        is_active,
        on_roster_since,
      }),
    ),
    history: history.map(
      ({ person_id, from_level, to_level, changed_at, effective_date }) => ({
        person_id,
        from_level,
        to_level,
        changed_at,
        effective_date,
      }),
    ),
  };
});

export const getRosterBaseline = cache(async () => {
  if (demoEnabled()) return null;
  const { data, error } = await publicDatabase()
    .from("roster_baseline")
    .select("baseline_date,import_date,person_ids")
    .eq("id", true)
    .maybeSingle();
  if (["42P01", "PGRST205"].includes(error?.code)) return null;
  if (error) throw Error("Could not read the roster baseline.");
  return data;
});

export async function getBaselineCandidate(through) {
  const { data, error } = await viewerDatabase().rpc(
    "hub_roster_baseline_candidate",
    { p_through: through },
  );
  if (error) throw Error("Could not read the first roster import.");
  return data[0];
}

export async function getReportInputs() {
  const [roster, records, baseline, series] = await Promise.all([
    getRosterReportInputs(),
    libraryRows(),
    getRosterBaseline(),
    getPublicSeries(),
  ]);
  const lessons = [];
  const materials = [];
  const seriesById = new Map(series.map((entry) => [entry.id, entry]));
  for (const row of records) {
    const group = seriesById.get(row.series_id);
    const entry = {
      id: row.id,
      title: row.title,
      created_at: row.created_at,
      series: group ? { title: group.title, slug: group.slug } : null,
      seriesOrder: row.series_order,
      recordHref: group
        ? seriesHref(group.slug) + "#" + row.kind + "-" + row.id
        : libraryRecordHref(row.kind, row.id),
    };
    if (row.kind === "lesson")
      lessons.push({ ...entry, lesson_date: row.item_date });
    else materials.push(entry);
  }
  return {
    ...roster,
    lessons,
    materials,
    baseline,
    seriesCount: series.length,
  };
}

// Authorize before fetching names for historical moves. These can include archived people.
export async function getLevelMoveNames(personIds) {
  if (!(await hasViewerSession())) {
    const { identity } = await import("./admin");
    if (!(await identity())) return null;
  }
  const ids = [...new Set(personIds)];
  const batches = [];
  for (let index = 0; index < ids.length; index += 50) {
    const batch = ids.slice(index, index + 50);
    batches.push(
      rows("people", "id,name", (q) => q.in("id", batch), { fresh: true }),
    );
  }
  const people = (await Promise.all(batches)).flat();
  const requested = new Set(ids);
  return new Map(
    people
      .filter(({ id }) => requested.has(id))
      .map(({ id, name }) => [id, name]),
  );
}
