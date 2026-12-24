"use server";

import { randomUUID } from "node:crypto";
import { redirect } from "next/navigation";
import { identity } from "../../../lib/admin";
import { viewerDatabase } from "../../../lib/content";
import { demoEnabled } from "../../../lib/demo.mjs";
import {
  libraryBucket,
  libraryEnabled,
  uuid,
} from "../../../lib/library-config.mjs";
import { expirePublicData } from "../../../lib/public-cache";
import { seriesSlug } from "../../../lib/series.mjs";

async function putCover(db, id, file) {
  if (!file || !file.size) return null;
  if (file.size > 750_000)
    throw Error("Choose a JPEG, PNG or WebP cover under 750 KB.");
  const bytes = Buffer.from(await file.arrayBuffer());
  let extension;
  if (bytes.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff])))
    extension = "jpg";
  else if (
    bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
  )
    extension = "png";
  else if (
    bytes.toString("ascii", 0, 4) === "RIFF" &&
    bytes.toString("ascii", 8, 12) === "WEBP"
  )
    extension = "webp";
  if (!extension) throw Error("Choose a JPEG, PNG or WebP cover.");
  const path = "series/" + id + "/" + randomUUID() + "." + extension;
  const { error } = await db.storage.from(libraryBucket).upload(path, bytes, {
    contentType: "image/" + (extension === "jpg" ? "jpeg" : extension),
    upsert: false,
  });
  if (error)
    throw Error("The cover could not be uploaded. Try a smaller image.");
  return path;
}

function ids(value) {
  if (!value) return [];
  const list = String(value).split(",");
  if (
    list.length > 500 ||
    list.some((id) => !uuid.test(id)) ||
    new Set(list).size !== list.length
  )
    throw Error("Choose up to 500 distinct Library items.");
  return list;
}

export async function saveSeries(_, form) {
  const user = await identity();
  if (
    !["Admin", "Editor"].includes(user?.role) ||
    !libraryEnabled() ||
    demoEnabled()
  )
    return { error: "Library editing is unavailable." };
  const action = form.get("action");
  if (!["create", "edit", "reorder", "delete", "group"].includes(action))
    return { error: "Choose a series action." };
  const id = action === "create" ? randomUUID() : form.get("id") || null;
  if (action !== "group" && !uuid.test(id || ""))
    return { error: "Choose a series." };
  const db = viewerDatabase();
  let items;
  let fields = {};
  let groupedCategory = "";
  try {
    items = ids(form.get("items"));
    if (["group", "reorder"].includes(action) && !items.length)
      throw Error("Select at least one Library item.");
    if (action === "reorder") fields.order = ids(form.get("expectedOrder"));
    if (action === "create" || action === "edit") {
      const title = String(form.get("title") ?? "").trim();
      const description = String(form.get("description") ?? "").trim();
      const speaker = String(form.get("speaker") ?? "").trim();
      const sort = Number(form.get("sort") || 0);
      if (
        !title ||
        title.length > 160 ||
        description.length > 280 ||
        speaker.length > 120 ||
        !Number.isSafeInteger(sort) ||
        sort < 0 ||
        sort > 99999
      )
        throw Error("Check the title, speaker, description and sort order.");
      const slug = seriesSlug(title);
      let finalSlug = slug;
      if (action === "create") {
        const { data, error } = await db
          .from("series")
          .select("id")
          .eq("slug", slug)
          .maybeSingle();
        if (error) throw Error("The series could not be checked. Try again.");
        if (data) finalSlug = slug + "-" + id.slice(0, 8);
      }
      fields = {
        title,
        description,
        speaker: speaker || null,
        slug: finalSlug,
        expected: form.get("expected"),
        is_published: form.get("published") === "on",
        sort_order: sort,
        cover_path: await putCover(db, id, form.get("cover")),
      };
    }
    const category = String(form.get("category") || "");
    if (action === "group") groupedCategory = category;
    if (
      action === "group" &&
      (!category.trim() || category.length > 160 || (id && !uuid.test(id)))
    )
      throw Error("Choose a valid group of items.");
    const result =
      action === "delete"
        ? await db.rpc("hub_library_delete_folder", {
            p_id: id,
            p_actor: user.email,
            p_expected: form.get("expected"),
            p_delete_items: form.get("deleteMode") === "all",
            p_title: form.get("confirmTitle"),
          })
        : action === "group"
          ? await db.rpc("hub_library_group_category", {
              p_id: id,
              p_actor: user.email,
              p_category: category,
              p_slug: seriesSlug(category),
              p_items: items,
            })
          : await db.rpc("hub_series_change", {
              p_id: id,
              p_actor: user.email,
              p_action: action,
              p_fields: fields,
              p_items: items,
            });
    const { error } = result;
    if (error)
      throw Error(
        error.code === "P0001"
          ? error.message
          : "The series could not be saved. Reload and try again.",
      );
  } catch (error) {
    return { error: error.message || "The series could not be saved." };
  }
  expirePublicData();
  if (action === "reorder") return { ok: true };
  if (action === "create") redirect("/admin/library/series/" + id + "?add=1");
  if (action === "group")
    redirect(
      "/admin/library?seriesSaved=1&grouped=" +
        encodeURIComponent(groupedCategory),
    );
  redirect(
    action === "delete"
      ? "/admin/library?seriesSaved=1"
      : "/admin/library/series/" + id + "?saved=1",
  );
}

export async function tidySeriesTitles(_, form) {
  const user = await identity();
  if (
    !["Admin", "Editor"].includes(user?.role) ||
    !libraryEnabled() ||
    demoEnabled()
  )
    return { error: "Library editing is unavailable." };
  const id = form.get("series");
  let rows;
  try {
    rows = JSON.parse(form.get("rows"));
  } catch {
    return { error: "Check the titles and try again." };
  }
  if (
    !uuid.test(id || "") ||
    !Array.isArray(rows) ||
    !rows.length ||
    rows.length > 1000 ||
    rows.some(
      (row) =>
        !uuid.test(row?.id || "") ||
        !uuid.test(row?.version || "") ||
        typeof row?.title !== "string" ||
        !row.title.trim() ||
        row.title.length > 180 ||
        /[\r\n]/.test(row.title),
    )
  )
    return { error: "Enter valid titles for each lesson." };
  const { data, error } = await viewerDatabase().rpc(
    "hub_tidy_library_titles",
    {
      p_series: id,
      p_actor: user.email,
      p_expected: form.get("expected"),
      p_rows: rows.map(({ id, title, version }) => ({
        id,
        title: title.trim(),
        version,
      })),
    },
  );
  if (error)
    return {
      error:
        error.code === "P0001"
          ? error.message
          : "Could not save the titles. Try again.",
    };
  expirePublicData();
  return { changed: data };
}
