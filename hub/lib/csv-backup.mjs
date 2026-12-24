import { crc32 } from "node:zlib";
import { goalsEnabled } from "./goal-config.mjs";
import { photoVariantsEnabled } from "./photo-config.mjs";
import { libraryEnabled } from "./library-config.mjs";

export const backupColumns = {
  people: "id,name,role,level,is_active,created_at,roster_version",
  level_history: "id,person_id,from_level,to_level,changed_at,effective_date",
  announcements:
    "id,title,body,date,is_important,is_published,created_at,publish_at,content_version",
  events:
    "id,title,date,start_time,location,description,ends_at,created_at,content_version",
  lessons:
    "id,title,lesson_date,quarter,year,leader_name,summary,link_url,storage_path,created_at,content_version",
  materials:
    "id,title,description,category,type,url,storage_path,sort_order,created_at,content_version",
  photos:
    "id,event_title,caption,alt_text,storage_path,taken_on,sort_order,created_at,content_version",
  audit_log: "id,actor_email,action,table_name,record_id,summary,created_at",
  quarter_snapshots:
    "id,year,quarter,captured_at,captured_by,active_total,counts",
  hub_content_trash: "id,kind,record,deleted_at",
};

function cell(value) {
  if (value == null) return "";
  let text = typeof value === "object" ? JSON.stringify(value) : String(value);
  // Prevent text fields from being evaluated as spreadsheet formulas on open.
  if (typeof value === "string" && /^[\s\uFEFF]*[=+@-]|^[\t\r\n]/.test(text))
    text = "'" + text;
  return '"' + text.replaceAll('"', '""') + '"';
}

async function* csv(db, table, fields) {
  if (table === "events") {
    const result = await db
      .from(table)
      .select("gathering_status", { head: true })
      .limit(1);
    if (!result.error)
      fields += ",gathering_status,gathering_kind,attendance,status_reason";
  }
  const dateField =
    table === "people"
      ? "on_roster_since"
      : table === "level_history"
        ? "is_starting_level"
        : null;
  if (dateField) {
    const { error } = await db
      .from(table)
      .select(dateField, { head: true })
      .limit(1);
    if (!error) fields += "," + dateField;
  }
  if (table === "photos" && photoVariantsEnabled())
    fields += ",event_id,medium_path,thumbnail_path,is_cover";
  const columns = fields.split(",");
  yield Buffer.from(fields + "\r\n", "utf8");
  let last;
  for (;;) {
    let query = db.from(table).select(fields).order("id").limit(250);
    if (last) query = query.gt("id", last);
    const { data, error } = await query;
    if (error || !data) throw Error("Cannot export " + table);
    if (!data.length) return;
    yield Buffer.from(
      data
        .map((row) => columns.map((column) => cell(row[column])).join(","))
        .join("\r\n") + "\r\n",
      "utf8",
    );
    last = data.at(-1).id;
  }
}

// Stored ZIP entries use trailing data descriptors so neither a CSV nor the
// full archive has to be buffered. Only the small central directory is held.
export async function* csvBackup(db) {
  const directory = [];
  let offset = 0;
  const tables = { ...backupColumns };
  const { error: baselineError } = await db
    .from("roster_baseline")
    .select("id", { head: true })
    .limit(1);
  if (!baselineError)
    tables.roster_baseline = "id,baseline_date,import_date,person_ids";
  else if (!["42P01", "PGRST205"].includes(baselineError.code))
    throw Error("Cannot export roster baseline.");
  if (goalsEnabled()) tables.goals = "id,year,scope,target";
  if (libraryEnabled()) {
    tables.series =
      "id,title,slug,description,speaker,cover_path,pdf_cover_path,pdf_cover_source,is_published,sort_order,created_at,updated_at";
    tables.library_items =
      "id,kind,title,description,category,item_date,speaker,source_type,source_url,preview_url,download_url,storage_path,preview_path,thumb_path,file_name,file_size_bytes,mime_type,page_count,sha256,is_published,is_pinned,uploaded_by,created_at,updated_at,deleted_at,content_version,series_id,series_order";
  }
  for (const [table, fields] of Object.entries(tables)) {
    const name = Buffer.from(table + ".csv");
    const start = offset;
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(8, 6);
    local.writeUInt16LE(33, 12); // DOS date for 1980-01-01.
    local.writeUInt16LE(name.length, 26);
    yield local;
    yield name;
    offset += local.length + name.length;
    let size = 0,
      checksum = 0;
    for await (const bytes of csv(db, table, fields)) {
      checksum = crc32(bytes, checksum);
      size += bytes.length;
      offset += bytes.length;
      if (offset > 0xffffffff - 65536)
        throw Error("Backup exceeds standard ZIP capacity.");
      yield bytes;
    }
    const descriptor = Buffer.alloc(16);
    descriptor.writeUInt32LE(0x08074b50);
    descriptor.writeUInt32LE(checksum, 4);
    descriptor.writeUInt32LE(size, 8);
    descriptor.writeUInt32LE(size, 12);
    yield descriptor;
    offset += descriptor.length;

    const header = Buffer.alloc(46);
    header.writeUInt32LE(0x02014b50);
    header.writeUInt16LE(20, 4);
    header.writeUInt16LE(20, 6);
    header.writeUInt16LE(8, 8);
    header.writeUInt16LE(33, 14);
    header.writeUInt32LE(checksum, 16);
    header.writeUInt32LE(size, 20);
    header.writeUInt32LE(size, 24);
    header.writeUInt16LE(name.length, 28);
    header.writeUInt32LE(start, 42);
    directory.push(Buffer.concat([header, name]));
  }

  const directorySize = directory.reduce((sum, entry) => sum + entry.length, 0);
  for (const entry of directory) yield entry;
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50);
  end.writeUInt16LE(directory.length, 8);
  end.writeUInt16LE(directory.length, 10);
  end.writeUInt32LE(directorySize, 12);
  end.writeUInt32LE(offset, 16);
  yield end;
}
