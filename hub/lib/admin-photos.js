import "server-only";
import { randomUUID } from "node:crypto";
import { viewerDatabase } from "./content";
import { uuid } from "./library-config.mjs";
import {
  photoBucket,
  photoByteLimit,
  photoObject,
  photoSizes,
} from "./photo-config.mjs";

export async function beginPhoto(user, { id, sizes }) {
  if (!uuid.test(id || "") || !sizes) throw Error("Choose the photo again.");
  const ticket = randomUUID();
  const variants = {};
  for (const slot of Object.keys(photoSizes)) {
    const { mime, bytes } = sizes[slot] || {};
    const ext =
      mime === "image/webp" ? "webp" : mime === "image/jpeg" ? "jpg" : null;
    if (
      !ext ||
      !Number.isSafeInteger(bytes) ||
      bytes < 1 ||
      bytes > photoByteLimit
    )
      throw Error("Each resized image must be WebP or JPEG and at most 10 MB.");
    variants[slot] = {
      mime,
      bytes,
      path: `photos/${id}/${ticket}/${slot}.${ext}`,
    };
  }
  const db = await viewerDatabase();
  const signed = {};
  const bucket = db.storage.from(photoBucket);
  await Promise.all(
    Object.entries(variants).map(async ([slot, { path }]) => {
      const { data, error } = await bucket.createSignedUploadUrl(path, {
        upsert: false,
      });
      if (error || !data?.signedUrl)
        throw Error("Could not prepare an upload. Try again.");
      signed[slot] = data.signedUrl;
    }),
  );
  const { error } = await db
    .from("hub_photo_uploads")
    .insert({ id: ticket, photo_id: id, actor_email: user.email, variants });
  if (error) throw Error("Could not register the upload. Try again.");
  return { ticket, signed };
}

async function verifyVariants(db, user, id, ticket) {
  if (!uuid.test(ticket || "")) throw Error("Start the upload again.");
  const result = await db
    .from("hub_photo_uploads")
    .select("variants,expires_at,consumed_at")
    .eq("id", ticket)
    .eq("photo_id", id)
    .eq("actor_email", user.email)
    .maybeSingle();
  const upload = result.data;
  if (
    result.error ||
    !upload ||
    (!upload.consumed_at && Date.parse(upload.expires_at) <= Date.now())
  )
    throw Error(
      "This upload expired. Remove the failed item and add the file again.",
    );
  if (upload.consumed_at) return;
  const bucket = db.storage.from(photoBucket);
  await Promise.all(
    Object.values(upload.variants).map(async ({ path, mime, bytes }) => {
      const { data } = await bucket.info(path);
      if (
        Number(data?.size ?? data?.metadata?.size) !== bytes ||
        (data?.contentType ?? data?.metadata?.mimetype) !== mime
      )
        throw Error(
          "A photo version is missing or incomplete. Retry this photo.",
        );
    }),
  );
}

function fields(input) {
  const album = typeof input.album === "string" ? input.album.trim() : "";
  const caption = typeof input.caption === "string" ? input.caption.trim() : "";
  const event = input.eventId || null;
  const date = typeof input.date === "string" ? input.date : "";
  const check = new Date(date);
  const order = Number(input.order);
  if (
    (event && !uuid.test(event)) ||
    !album ||
    album.length > 180 ||
    caption.length > 300 ||
    !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
    date.startsWith("0000") ||
    !Number.isFinite(+check) ||
    check.toISOString().slice(0, 10) !== date ||
    !Number.isInteger(order) ||
    order < 0 ||
    order > 99999
  )
    throw Error(
      "Enter an album name, a valid date, and a sort order from 0 to 99999.",
    );
  return {
    event_title: album,
    event_id: event,
    caption,
    taken_on: date,
    is_cover: input.cover === true,
    sort_order: order,
  };
}

export async function cleanupPhoto(id) {
  const db = await viewerDatabase();
  const { data, error } = await db
    .from("hub_photo_cleanup")
    .select("objects")
    .eq("id", id)
    .maybeSingle();
  if (error) throw Error("Could not check file removal.");
  if (!data) return true;
  const buckets = new Map();
  for (const path of data.objects.filter(Boolean)) {
    const object = photoObject(path, id);
    if (!object) return false;
    const paths = buckets.get(object.bucket) || [];
    paths.push(object.path);
    buckets.set(object.bucket, paths);
  }
  const results = await Promise.all(
    [...buckets].map(([bucket, paths]) =>
      db.storage.from(bucket).remove(paths),
    ),
  );
  if (results.some(({ error }) => error)) return false;
  return !(await db.from("hub_photo_cleanup").delete().eq("id", id)).error;
}

export async function changePhoto(user, input) {
  const { id, ticket, version, action } = input;
  if (
    !uuid.test(id || "") ||
    !["create", "edit", "delete", "cleanup"].includes(action) ||
    (["edit", "delete"].includes(action) && !uuid.test(version || ""))
  )
    throw Error("Refresh and try again.");
  if (action === "cleanup") return { cleanup: await cleanupPhoto(id) };
  const patch = action === "delete" ? {} : fields(input);
  const db = await viewerDatabase();
  if (action === "create") await verifyVariants(db, user, id, ticket);
  const { data, error } = await db.rpc("hub_photo_change", {
    p_id: id,
    p_ticket: ticket || null,
    p_version: version || null,
    p_actor: user.email,
    p_action: action,
    p_fields: patch,
  });
  if (error)
    throw Error(
      error.code === "P0001"
        ? error.message
        : "Could not save the photo. Refresh and try again.",
    );
  if (action === "delete") {
    // The record and cleanup job were committed together. Safe to retry removal.
    data.cleanup = await cleanupPhoto(id).catch(() => false);
  }
  return data;
}

export async function renameAlbum(user, input) {
  const clean = (value) => (typeof value === "string" ? value.trim() : "");
  const from = clean(input.from),
    to = clean(input.title);
  if (!from || !to || from.length > 180 || to.length > 180)
    throw Error("Enter a name up to 180 characters.");
  const { data, error } = await viewerDatabase().rpc("hub_rename_photo_album", {
    p_actor: user.email,
    p_from: from,
    p_to: to,
  });
  if (error)
    throw Error(
      error.code === "P0001" ? error.message : "Could not rename the album.",
    );
  return { count: data, title: to };
}
