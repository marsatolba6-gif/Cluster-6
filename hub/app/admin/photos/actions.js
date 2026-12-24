"use server";
import { expirePublicData } from "../../../lib/public-cache";
import { identity } from "../../../lib/admin";
import {
  beginPhoto,
  changePhoto,
  renameAlbum,
} from "../../../lib/admin-photos";
import { demoEnabled } from "../../../lib/demo.mjs";
import { photoVariantsEnabled } from "../../../lib/photo-config.mjs";

async function photoAction(handler, input) {
  const user = await identity();
  if (
    !user ||
    !["Admin", "Editor"].includes(user.role) ||
    demoEnabled() ||
    !photoVariantsEnabled()
  )
    return { error: "Photo editing is unavailable." };
  try {
    return await handler(user, input);
  } catch (error) {
    return { error: error.message || "Could not complete the photo action." };
  }
}

export async function beginPhotoUpload(input) {
  return photoAction(beginPhoto, input);
}

export async function savePhotoChange(input) {
  const result = await photoAction(changePhoto, input);
  if (!result.error && input.action !== "cleanup") expirePublicData();
  return result;
}

export async function saveAlbumName(_, form) {
  const result = await photoAction(renameAlbum, {
    from: form.get("from"),
    title: form.get("title"),
  });
  if (!result.error) expirePublicData();
  return result;
}
