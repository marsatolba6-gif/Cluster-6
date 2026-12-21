export function photoVariantsEnabled() {
  const override = process.env.HUB_PHOTO_VARIANTS;
  if (override !== undefined) return override === "true";
  return (
    process.env.VERCEL_ENV === "production" &&
    process.env.SUPABASE_URL?.replace(/\/$/, "") ===
      "https://zmwxawjnlyvqkafaehud.supabase.co"
  );
}
export const photoBucket = "cluster6-photos";
export const photoSizes = { original: 2000, medium: 1200, thumb: 480 };
export const photoByteLimit = 10 * 1024 * 1024;

export function photoObject(path, id) {
  if (
    typeof path !== "string" ||
    !/^[a-zA-Z0-9_./-]+$/.test(path) ||
    path.includes("..")
  )
    return null;
  if (path.startsWith("photos/" + id + "/"))
    return { bucket: photoBucket, path };
  if (path.startsWith("photos/")) return { bucket: "cluster6-private", path };
  return null;
}
