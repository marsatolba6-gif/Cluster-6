import "server-only";
import { randomUUID } from "node:crypto";
import { viewerDatabase } from "./content";
import {
  libraryBucket,
  libraryLink,
  libraryPreview,
  maxLibraryUpload,
  storedLibraryFile,
  uploadTypes,
  uuid,
} from "./library-config.mjs";

export async function libraryRecord(id) {
  if (!uuid.test(id || "")) return null;
  const db = await viewerDatabase();
  const { data, error } = await db
    .from("library_items")
    .select("*")
    .eq("id", id)
    .is("deleted_at", null)
    .maybeSingle();
  if (error) throw Error("Library is unavailable.");
  return data;
}

export async function libraryList({ kind, category, search, page }) {
  const db = await viewerDatabase();
  let query = db
    .from("library_items")
    .select("*", { count: "exact" })
    .is("deleted_at", null);
  if (kind) query = query.eq("kind", kind);
  if (category) query = query.eq("category", category);
  if (search)
    query = query.ilike("title", "%" + search.replace(/[%_*\\]/g, "") + "%");
  const { data, count, error } = await query
    .order("is_pinned", { ascending: false })
    .order("item_date", { ascending: false })
    .order("id")
    .range((page - 1) * 20, page * 20 - 1);
  if (error) throw Error("Library is unavailable.");
  return { records: data, count };
}

export async function libraryCategories() {
  const db = await viewerDatabase();
  const categories = new Set();
  for (let start = 0; ; start += 500) {
    const { data, error } = await db
      .from("library_items")
      .select("category")
      .is("deleted_at", null)
      .order("id")
      .range(start, start + 499);
    if (error) throw Error("Library categories are unavailable.");
    for (const row of data) if (row.category) categories.add(row.category);
    if (data.length < 500)
      return [...categories].sort((a, b) => a.localeCompare(b));
  }
}

const text = (s) => (typeof s === "string" ? s.trim() : "");

export async function signLibraryUpload(user, input) {
  const original = text(input.name);
  const ext = original.split(".").pop().toLowerCase();
  const mime = Object.hasOwn(uploadTypes, ext) ? uploadTypes[ext] : null;
  if (
    !uuid.test(input.id || "") ||
    !["file", "preview"].includes(input.slot) ||
    !mime ||
    (input.slot === "preview" && ext !== "pdf") ||
    !Number.isSafeInteger(input.bytes) ||
    input.bytes < 1 ||
    input.bytes > maxLibraryUpload
  )
    throw Error(
      "Choose a supported file up to 25 MB. A preview must be a PDF.",
    );
  const fileName =
    original
      .replace(/[^a-zA-Z0-9_.-]+/g, "-")
      .replace(/^\.+/, "")
      .slice(0, 100) || "file." + ext;
  const ticket = randomUUID();
  const path =
    "library/" + input.id + "/" + ticket + "/" + input.slot + "." + ext;
  const db = await viewerDatabase();
  const { data, error } = await db.storage
    .from(libraryBucket)
    .createSignedUploadUrl(path, { upsert: false });
  if (error || !data?.signedUrl)
    throw Error("Storage could not start the upload. Try again.");
  if (
    (
      await db.from("hub_library_uploads").insert({
        id: ticket,
        item_id: input.id,
        actor_email: user.email,
        slot: input.slot,
        path,
        file_name: fileName,
        mime_type: mime,
        bytes: input.bytes,
      })
    ).error
  )
    throw Error("Could not register this upload. Try again.");
  return { ticket, url: data.signedUrl, mime };
}

function matchesSignature(bytes, mime) {
  switch (mime) {
    case "application/pdf":
      return bytes.toString("ascii").startsWith("%PDF-");
    case "image/jpeg":
      return bytes.subarray(0, 3).equals(Buffer.from("ffd8ff", "hex"));
    case "image/png":
      return bytes
        .subarray(0, 8)
        .equals(Buffer.from("89504e470d0a1a0a", "hex"));
    case "image/webp":
      return (
        bytes.toString("ascii", 0, 4) === "RIFF" &&
        bytes.toString("ascii", 8, 12) === "WEBP"
      );
    case uploadTypes.ppt:
    case "application/msword":
      return bytes
        .subarray(0, 8)
        .equals(Buffer.from("d0cf11e0a1b11ae1", "hex"));
    case uploadTypes.pptx:
    case "application/vnd.openxmlformats-officedocument.wordprocessingml.document":
      return bytes.subarray(0, 4).equals(Buffer.from("504b0304", "hex"));
    default:
      return false;
  }
}

async function readUploadRange(url, start, end, size) {
  const response = await fetch(url, {
    headers: { Range: "bytes=" + start + "-" + end },
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(8000),
  });
  if (
    response.status !== 206 ||
    !response.body ||
    response.headers.get("content-range") !==
      "bytes " + start + "-" + end + "/" + size
  ) {
    void response.body?.cancel().catch(() => {});
    throw Error("Storage could not verify the file.");
  }

  const expected = end - start + 1;
  const reader = response.body.getReader();
  const parts = [];
  let bytes = 0;
  try {
    while (bytes < expected) {
      const { done, value } = await reader.read();
      if (done || bytes + value.length > expected)
        throw Error("Storage returned an incomplete file check.");
      parts.push(value);
      bytes += value.length;
    }
  } finally {
    void reader.cancel().catch(() => {});
  }
  return Buffer.concat(parts);
}

async function isOfficeFile(url, size, member) {
  const tailStart = Math.max(0, size - 65557);
  const tail = await readUploadRange(url, tailStart, size - 1, size);
  const marker = tail.lastIndexOf(Buffer.from("504b0506", "hex"));
  if (
    marker < 0 ||
    marker + 22 > tail.length ||
    marker + 22 + tail.readUInt16LE(marker + 20) !== tail.length
  )
    return false;
  const length = tail.readUInt32LE(marker + 12);
  const start = tail.readUInt32LE(marker + 16);
  if (!length || length > 262144 || start + length > tailStart + marker)
    return false;
  const directory =
    start >= tailStart
      ? tail.subarray(start - tailStart, start - tailStart + length)
      : await readUploadRange(url, start, start + length - 1, size);
  const names = new Set();
  for (let index = 0; index < directory.length;) {
    if (
      index + 46 > directory.length ||
      directory.readUInt32LE(index) !== 0x02014b50
    )
      return false;
    const nameEnd = index + 46 + directory.readUInt16LE(index + 28);
    const entryEnd =
      nameEnd +
      directory.readUInt16LE(index + 30) +
      directory.readUInt16LE(index + 32);
    if (entryEnd > directory.length) return false;
    names.add(directory.toString("utf8", index + 46, nameEnd).toLowerCase());
    index = entryEnd;
  }
  return (
    names.has("[content_types].xml") &&
    names.has(member) &&
    ![...names].some((name) => name.endsWith("/vbaproject.bin"))
  );
}

async function verifyUpload(db, user, itemId, ticketId, slot) {
  if (!ticketId) return;
  if (!uuid.test(ticketId)) throw Error("Choose the file again.");
  const { data: ticket, error } = await db
    .from("hub_library_uploads")
    .select("*")
    .eq("id", ticketId)
    .eq("item_id", itemId)
    .eq("actor_email", user.email)
    .eq("slot", slot)
    .is("consumed_at", null)
    .gt("expires_at", new Date().toISOString())
    .maybeSingle();
  if (error || !ticket)
    throw Error("The upload expired. Choose the file again.");
  const bucket = db.storage.from(libraryBucket);
  const { data: info } = await bucket.info(ticket.path);
  if (
    Number(info?.size ?? info?.metadata?.size) !== Number(ticket.bytes) ||
    (info?.contentType ?? info?.metadata?.mimetype) !== ticket.mime_type
  )
    throw Error("The stored file size or type differs from the selected file.");
  const { data: signed } = await bucket.createSignedUrl(ticket.path, 60);
  if (!signed?.signedUrl) throw Error("Could not verify the stored file.");
  const size = Number(ticket.bytes);
  const prefix = await readUploadRange(
    signed.signedUrl,
    0,
    Math.min(size - 1, 31),
    size,
  );
  if (
    !matchesSignature(prefix, ticket.mime_type) ||
    (ticket.mime_type === uploadTypes.docx &&
      !(await isOfficeFile(signed.signedUrl, size, "word/document.xml"))) ||
    (ticket.mime_type === uploadTypes.pptx &&
      !(await isOfficeFile(signed.signedUrl, size, "ppt/presentation.xml")))
  )
    throw Error("The stored file is not the selected file type.");
}

function validDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith("0000"))
    return false;
  const date = new Date(value);
  return Number.isFinite(+date) && date.toISOString().slice(0, 10) === value;
}

function itemFields(input, old) {
  const { kind, source } = input;
  const title = text(input.title);
  const description = text(input.description);
  const category = text(input.category);
  const itemDate = text(input.itemDate);
  const speaker = kind === "lesson" ? text(input.speaker) || null : null;
  if (
    !["lesson", "material"].includes(kind) ||
    !title ||
    title.length > 180 ||
    description.length > 140 ||
    /[\r\n]/.test(description) ||
    !category ||
    category.length > 60 ||
    (speaker?.length ?? 0) > 120 ||
    !validDate(itemDate)
  )
    throw Error(
      "Enter a title, category, valid date, and a one-line description up to 140 characters.",
    );
  const file = source === "upload" ? old?.storage_path : null;
  const link = source === "upload" ? null : libraryLink(input.url);
  if (source === "upload") {
    if (!file && !input.fileTicket) throw Error("Choose a file to upload.");
  } else if (
    !link ||
    !["provider", "other"].includes(source) ||
    (source === "provider") !== (link.type !== "link") ||
    input.fileTicket ||
    input.previewTicket
  ) {
    throw Error("Enter an HTTPS link that matches the selected source.");
  }
  return {
    kind,
    title,
    description,
    category,
    item_date: itemDate,
    speaker,
    source_type: link?.type ?? "upload",
    source_url: link?.url ?? null,
    preview_url: link?.frame ?? null,
    download_url: link?.url ?? null,
    storage_path: file ?? null,
    preview_path:
      source === "upload" && !input.removePreview
        ? (old?.preview_path ?? null)
        : null,
    file_name: file ? old.file_name : null,
    file_size_bytes: file ? old.file_size_bytes : null,
    mime_type: file ? old.mime_type : null,
    is_published: input.published === true,
    is_pinned: input.pinned === true,
  };
}

export async function saveLibrary(user, input) {
  const { id, version, action } = input;
  if (
    !uuid.test(id || "") ||
    (version && !uuid.test(version)) ||
    !["save", "pin", "publish", "delete", "restore"].includes(action)
  )
    throw Error("Reload this page and try again.");
  const db = await viewerDatabase();
  let fields = {};
  if (action === "save") {
    const old = version ? await libraryRecord(id) : null;
    if (version && old?.content_version !== version)
      throw Error("This item changed. Reload before saving.");
    fields = itemFields(input, old);
    await Promise.all([
      verifyUpload(db, user, id, input.fileTicket, "file"),
      verifyUpload(db, user, id, input.previewTicket, "preview"),
    ]);
  }
  const { data, error } = await db.rpc("hub_library_change", {
    p_id: id,
    p_version: version || null,
    p_actor: user.email,
    p_action: action,
    p_fields: fields,
    p_file: action === "save" ? input.fileTicket || null : null,
    p_preview: action === "save" ? input.previewTicket || null : null,
  });
  if (error?.code === "P0001") throw Error(error.message);
  if (error)
    throw Error("Could not save the item. Reload the Library before retrying.");
  return data;
}

export async function libraryFileUrl(row, view) {
  if (!row) return null;
  const preview = view === "preview" ? libraryPreview(row) : null;
  if (preview?.mode === "frame") return preview;

  if (view === "download" && row.source_type !== "upload") {
    const link = libraryLink(row.source_url);
    return link ? { mode: "link", url: link.url } : null;
  }
  const path =
    view === "preview"
      ? preview?.path
      : view === "thumbnail"
        ? row.thumb_path
        : row.storage_path;
  const bucket = storedLibraryFile(path, row.id);
  if (!bucket) return null;
  const { data, error } = await (
    await viewerDatabase()
  ).storage
    .from(bucket)
    .createSignedUrl(
      path,
      180,
      view === "download" ? { download: row.file_name || "library-file" } : {},
    );
  return !error && data?.signedUrl
    ? { mode: view === "preview" ? "pdf" : view, url: data.signedUrl }
    : null;
}

export async function startSeriesBatch(user, input) {
  const { batch, series, items, published } = input;
  if (
    !uuid.test(batch || "") ||
    !uuid.test(series || "") ||
    !Array.isArray(items) ||
    items.length < 1 ||
    items.length > 100 ||
    items.some((id) => !uuid.test(id || "")) ||
    new Set(items).size !== items.length ||
    typeof published !== "boolean"
  )
    throw Error("Choose a series and up to 100 lessons.");
  const { error } = await viewerDatabase().rpc("hub_start_series_batch", {
    p_batch: batch,
    p_series: series,
    p_actor: user.email,
    p_items: items,
    p_published: published,
  });
  if (error)
    throw Error(
      error.code === "P0001" ? error.message : "Could not start the batch.",
    );
  return { batch };
}

export async function saveSeriesLesson(user, input) {
  const { batch, id } = input;
  if (!uuid.test(batch || "") || !uuid.test(id || ""))
    throw Error("Invalid lesson batch.");
  const db = viewerDatabase();
  const { data, error: lookup } = await db
    .from("hub_series_batches")
    .select("items,saved")
    .eq("id", batch)
    .eq("actor_email", user.email)
    .maybeSingle();
  if (lookup || !data?.items.includes(id))
    throw Error("Lesson batch unavailable.");
  if (data.saved.includes(id)) return { id };
  const fields = itemFields({ ...input, kind: "lesson" }, null);
  await Promise.all([
    verifyUpload(db, user, id, input.fileTicket, "file"),
    verifyUpload(db, user, id, input.previewTicket, "preview"),
  ]);
  const { error } = await db.rpc("hub_save_series_lesson", {
    p_batch: batch,
    p_id: id,
    p_actor: user.email,
    p_fields: fields,
    p_file: input.fileTicket || null,
    p_preview: input.previewTicket || null,
  });
  if (error)
    throw Error(
      error.code === "P0001"
        ? error.message
        : "Could not save the lesson. Retry the failed row.",
    );
  return { id };
}
