"use server";

import { randomUUID } from "node:crypto";
import { identity } from "../../../lib/admin";
import { libraryFileUrl } from "../../../lib/admin-library";
import { adminSeriesRecord, seriesMembers } from "../../../lib/admin-series";
import { viewerDatabase } from "../../../lib/content";
import { demoEnabled } from "../../../lib/demo.mjs";
import {
  libraryBucket,
  libraryEnabled,
  uuid,
} from "../../../lib/library-config.mjs";
import { expirePublicData } from "../../../lib/public-cache";
import { firstSeriesPdf } from "../../../lib/series-pdf-cover.mjs";

async function editor() {
  const user = await identity();
  return libraryEnabled() &&
    !demoEnabled() &&
    ["Admin", "Editor"].includes(user?.role)
    ? user
    : null;
}

async function current(id) {
  const [series, items] = await Promise.all([
    adminSeriesRecord(id),
    seriesMembers(id),
  ]);
  const first = firstSeriesPdf(items);
  return series && first && series.pdf_cover_source !== first.path
    ? first
    : null;
}

export async function preparePdfCover(id) {
  if (!uuid.test(id || "") || !(await editor())) return null;
  const first = await current(id);
  if (!first) return null;
  const file = await libraryFileUrl(first.item, "preview");
  return file?.mode === "pdf" ? { url: file.url, source: first.path } : null;
}

export async function savePdfCover(form) {
  const user = await editor();
  const id = form.get("series");
  const source = form.get("source");
  const blob = form.get("cover");
  if (
    !user ||
    !uuid.test(id || "") ||
    !(blob instanceof File) ||
    blob.type !== "image/webp" ||
    blob.size < 12 ||
    blob.size > 150000
  )
    return { error: "Choose a WebP cover up to 150 KB." };
  const first = await current(id);
  if (!first || first.path !== source)
    return { error: "The first PDF has changed." };
  const bytes = Buffer.from(await blob.arrayBuffer());
  if (
    bytes.toString("ascii", 0, 4) !== "RIFF" ||
    bytes.toString("ascii", 8, 12) !== "WEBP"
  )
    return { error: "The cover is not a WebP image." };
  const object = "series/" + id + "/" + randomUUID() + ".webp";
  const db = viewerDatabase();
  const bucket = db.storage.from(libraryBucket);
  const { error: uploadError } = await bucket.upload(object, bytes, {
    contentType: "image/webp",
    upsert: false,
  });
  if (uploadError) return { error: "Could not save the cover image." };
  const { error } = await db.rpc("hub_save_pdf_series_cover", {
    p_id: id,
    p_source: source,
    p_path: object,
    p_actor: user.email,
  });
  if (error) {
    // Confirm the write did not commit before cleaning up this specific new asset.
    const { data: saved, error: checkError } = await db
      .from("series")
      .select("pdf_cover_path")
      .eq("id", id)
      .maybeSingle();
    if (!checkError && saved?.pdf_cover_path !== object)
      await bucket.remove([object]);
    if (saved?.pdf_cover_path !== object)
      return { error: "Could not apply the series cover." };
  }
  expirePublicData();
  return { ok: true };
}
