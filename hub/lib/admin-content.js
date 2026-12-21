import "server-only";
import { randomUUID } from "node:crypto";
import { viewerDatabase, fixture } from "./content";
import {
  gatheringStatuses,
  gatheringKinds,
  needsGatheringReason,
} from "./gatherings.mjs";
import { goalsEnabled } from "./goal-config.mjs";
import { photoVariantsEnabled } from "./photo-config.mjs";
import { libraryEnabled } from "./library-config.mjs";
import { demoEnabled } from "./demo.mjs";
import { contentFields, materialTypes, maxUpload } from "./content-fields.mjs";

const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const bucket = "cluster6-private";
const dateField = {
  announcements: "date",
  events: "date",
  lessons: "lesson_date",
  materials: "created_at",
  photos: "created_at",
};

export async function contentList(kind, page) {
  if (demoEnabled()) {
    const sample = (await fixture())[kind] ?? [];
    return { records: sample, count: sample.length };
  }
  const { data, count, error } = await (
    await viewerDatabase()
  )
    .from(kind)
    .select("*", { count: "exact" })
    .order(dateField[kind], { ascending: false })
    .order("id")
    .range((page - 1) * 25, page * 25 - 1);
  if (error) throw Error("Content is unavailable.");
  return { records: data, count };
}

export async function contentRecord(kind, id) {
  if (!uuid.test(id)) return null;
  const { data, error } = await (
    await viewerDatabase()
  )
    .from(kind)
    .select("*")
    .eq("id", id)
    .maybeSingle();
  if (error) throw Error("Content is unavailable.");
  return data;
}

function validDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith("0000"))
    return false;
  const date = new Date(value);
  return !Number.isNaN(+date) && date.toISOString().slice(0, 10) === value;
}

function validate(kind, form, old) {
  const fields = {};
  for (const [key, label, type, required, limit] of contentFields[kind]) {
    const raw = form.get(key);
    const value = typeof raw === "string" ? raw.trim() : "";
    if (required && !value) throw Error(label + " is required.");
    if (limit && value.length > limit) throw Error(label + " is too long.");
    if (type === "checkbox") fields[key] = value === "on";
    else if (type === "date") {
      if (value && !validDate(value))
        throw Error("Enter a valid " + label.toLowerCase() + ".");
      fields[key] = value || null;
    } else if (type === "time") {
      if (!/^(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/.test(value))
        throw Error("Enter a valid start time.");
      fields[key] = value;
    } else if (type === "datetime-local") {
      if (
        value &&
        (!validDate(value.slice(0, 10)) ||
          !/^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d$/.test(value))
      )
        throw Error("Enter a valid " + label.toLowerCase() + ".");
      fields[key] = value ? value + ":00+08:00" : null;
    } else if (type === "url") fields[key] = value ? httpsLink(value) : null;
    else fields[key] = value;
  }
  if (
    kind === "events" &&
    fields.ends_at &&
    Date.parse(fields.ends_at) <=
      Date.parse(fields.date + "T" + fields.start_time + "+08:00")
  )
    throw Error("End time must be after the start.");
  if (kind === "events") {
    fields.gathering_status =
      form.get("gathering_status") ?? old?.gathering_status ?? "scheduled";
    fields.gathering_kind =
      form.get("gathering_kind") ?? old?.gathering_kind ?? "event";
    if (
      !Object.hasOwn(gatheringStatuses, fields.gathering_status) ||
      !Object.hasOwn(gatheringKinds, fields.gathering_kind)
    )
      throw Error("Choose a gathering status and type.");
    if (fields.gathering_status === "not_held" && !goalsEnabled())
      throw Error("Not held becomes available after the attendance migration.");
    const reason = form.get("status_reason") ?? old?.status_reason ?? "";
    fields.status_reason =
      typeof reason === "string" ? reason.trim() || null : null;
    if ((fields.status_reason?.length ?? 0) > 500)
      throw Error("Keep the reason to 500 characters.");
    if (needsGatheringReason(fields) && !fields.status_reason)
      throw Error(
        "Explain why the gathering was skipped, cancelled, or disrupted.",
      );
    const attendance = form.get("attendance") ?? old?.attendance ?? "";
    if (
      attendance !== "" &&
      (!/^\d{1,6}$/.test(String(attendance)) || Number(attendance) > 100000)
    )
      throw Error("Enter a whole attendance count from 0 to 100,000.");
    fields.attendance =
      fields.gathering_status === "held" && attendance !== ""
        ? Number(attendance)
        : null;
    if (
      fields.gathering_status === "held" &&
      Date.parse(
        fields.ends_at || fields.date + "T" + fields.start_time + "+08:00",
      ) > Date.now()
    )
      throw Error(
        "You can mark a gathering held after its scheduled time has passed.",
      );
  }
  if (kind === "lessons") {
    fields.storage_path = fields.link_url ? null : (old?.storage_path ?? null);
    if (!fields.link_url && !fields.storage_path)
      throw Error("Enter an HTTPS lesson link.");
  }
  if (kind === "materials") {
    fields.sort_order = old?.sort_order ?? 0;
    const source = form.get("source");
    if (source === "link") {
      fields.url = httpsLink(form.get("url"));
      fields.storage_path = null;
      fields.type = materialTypes.includes(form.get("type"))
        ? form.get("type")
        : "Link";
    } else if (source === "file") {
      fields.url = null;
      fields.storage_path = old?.storage_path ?? null;
      fields.type = old?.type ?? "Other";
    } else throw Error("Choose a link or file.");
  }
  if (kind === "photos") {
    fields.sort_order = old?.sort_order ?? 0;
    fields.storage_path = old?.storage_path ?? null;
  }
  return fields;
}

function httpsLink(value) {
  let url;
  try {
    url =
      typeof value === "string" && value.length <= 2048
        ? new URL(value.trim())
        : null;
  } catch {
    throw Error("Enter a valid HTTPS link.");
  }
  if (!url || url.protocol !== "https:" || url.username || url.password)
    throw Error("Enter a valid HTTPS link.");
  return url.href;
}

async function uploadType(file, kind) {
  if (file.size > maxUpload) throw Error("Choose a file no larger than 3 MB.");
  const bytes = Buffer.from(await file.arrayBuffer());
  const start = bytes.subarray(0, 16);
  const image = start.subarray(0, 3).equals(Buffer.from([255, 216, 255]))
    ? ["jpg", "image/jpeg"]
    : start
          .subarray(0, 8)
          .equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
      ? ["png", "image/png"]
      : start.toString("ascii", 0, 4) === "RIFF" &&
          start.toString("ascii", 8, 12) === "WEBP"
        ? ["webp", "image/webp"]
        : null;
  if (image) return image;
  if (kind === "materials") {
    if (start.toString("ascii").startsWith("%PDF-"))
      return ["pdf", "application/pdf"];
    if (
      /\.doc$/i.test(file.name) &&
      start.subarray(0, 8).equals(Buffer.from("d0cf11e0a1b11ae1", "hex"))
    )
      return ["doc", "application/msword"];
    if (
      /\.docx$/i.test(file.name) &&
      start.subarray(0, 4).equals(Buffer.from([80, 75, 3, 4])) &&
      bytes.includes(Buffer.from("word/document.xml")) &&
      !bytes.includes(Buffer.from("vbaProject.bin"))
    )
      return [
        "docx",
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      ];
  }
  throw Error(
    kind === "photos"
      ? "Use a JPEG, PNG or WebP photo."
      : "Use a PDF, DOC, DOCX, JPEG, PNG or WebP file.",
  );
}

export async function writeContent(user, form) {
  if (!["Admin", "Editor"].includes(user?.role) || demoEnabled())
    return { status: 403, message: "Editing is unavailable." };
  const kind = form.get("kind");
  if (kind === "photos" && photoVariantsEnabled())
    return { status: 409, message: "Use the Photos upload screen." };
  if (libraryEnabled() && ["lessons", "materials"].includes(kind))
    return { status: 409, message: "Use the Library to edit this item." };
  const action = form.get("intent");
  const id = form.get("id");
  const version = form.get("version");
  if (
    !Object.hasOwn(contentFields, kind) ||
    !["create", "edit", "delete", "restore"].includes(action) ||
    !uuid.test(id ?? "") ||
    (["edit", "delete"].includes(action) && !uuid.test(version ?? ""))
  )
    return { status: 400, message: "Reload this section and try again." };

  const db = await viewerDatabase();
  let fields = {};
  let newPath;
  if (action === "create" || action === "edit") {
    const old = action === "edit" ? await contentRecord(kind, id) : null;
    if (action === "edit" && old?.content_version !== version)
      return {
        status: 409,
        message: "This item changed. Reload the section and try again.",
      };
    try {
      fields = validate(kind, form, old);
      if (
        kind === "events" &&
        (fields.gathering_status !== "scheduled" ||
          fields.gathering_kind !== "event" ||
          fields.status_reason)
      ) {
        const { error } = await db
          .from("events")
          .select("gathering_status", { head: true })
          .limit(1);
        if (error)
          return {
            status: 503,
            message:
              "Run 07-gathering-reports.sql before saving a gathering report.",
          };
      }
      const upload = form.get("file");
      const canUpload =
        kind === "photos" ||
        (kind === "materials" && form.get("source") === "file");
      if (canUpload && upload instanceof File && upload.size) {
        const [ext, contentType] = await uploadType(upload, kind);
        const basename =
          upload.name
            .replace(/\.[^.]*$/, "")
            .replace(/[^a-zA-Z0-9_-]+/g, "-")
            .slice(0, 64) || "file";
        newPath = `${kind}/${randomUUID()}/${basename}.${ext}`;
        const { error } = await db.storage
          .from(bucket)
          .upload(newPath, upload, { contentType, upsert: false });
        if (error) return { status: 503, message: "Upload failed. Try again." };
        fields.storage_path = newPath;
        if (kind === "materials") fields.type = ext === "pdf" ? "PDF" : "Other";
      }
      if (canUpload && !fields.storage_path)
        throw Error("Choose a file to upload.");
    } catch (error) {
      return { status: 400, message: error.message };
    }
  }

  const { data, error } = await db.rpc("hub_content_change", {
    p_kind: kind,
    p_action: action,
    p_actor: user.email,
    p_id: id,
    p_version: version || null,
    p_fields: fields,
  });
  // Only discard an upload when PostgreSQL confirmed a rollback or duplicate ID.
  // On an uncertain network result the record may already reference the file.
  if (
    newPath &&
    (data?.created === false ||
      /^PGRST20[24]$/.test(error?.code ?? "") ||
      /^(?:P0001|(?:22|23|42)[0-9A-Z]{3})$/.test(error?.code ?? ""))
  )
    await db.storage.from(bucket).remove([newPath]);
  if (error?.code === "P0001") return { status: 409, message: error.message };
  if (error)
    return {
      status: 503,
      message:
        "Could not save this item. Check that 05-content.sql has been applied, then reload before retrying.",
    };
  return { status: 200, ...data };
}
