export function libraryEnabled() {
  const override = process.env.HUB_UNIFIED_LIBRARY;
  if (override !== undefined) return override === "true";

  // Enable by default only on the production database migrated for Cluster 6.
  return (
    process.env.VERCEL_ENV === "production" &&
    process.env.SUPABASE_URL?.replace(/\/$/, "") ===
      "https://zmwxawjnlyvqkafaehud.supabase.co"
  );
}
export const libraryBucket = "cluster6-library";
export const maxLibraryUpload = 25 * 1024 * 1024;
export const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
export const uploadTypes = {
  pdf: "application/pdf",
  ppt: "application/vnd.ms-powerpoint",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
};
export const sourceLabels = {
  upload: "Upload",
  drive: "Drive",
  slides: "Slides",
  onedrive: "OneDrive",
  link: "Link",
};

export function libraryLink(value) {
  let url;
  try {
    url =
      typeof value === "string" && value.length <= 2048
        ? new URL(value.trim())
        : null;
  } catch {
    return null;
  }
  if (
    !url ||
    url.protocol !== "https:" ||
    url.username ||
    url.password ||
    url.port
  )
    return null;
  const id = "[a-zA-Z0-9_-]+";
  const host = url.hostname;
  let type = "link";
  let frame = null;
  if (host === "drive.google.com") {
    type = "drive";
    const file =
      url.pathname.match(new RegExp("^/file/d/(" + id + ")(?:/|$)"))?.[1] ||
      url.searchParams.get("id");
    if (file && new RegExp("^" + id + "$").test(file)) {
      const preview = new URL(
        "https://drive.google.com/file/d/" + file + "/preview",
      );
      const resourceKey = url.searchParams.get("resourcekey");
      if (resourceKey) preview.searchParams.set("resourcekey", resourceKey);
      frame = preview.href;
    }
  } else if (
    host === "docs.google.com" &&
    url.pathname.startsWith("/presentation/")
  ) {
    type = "slides";
    const deck = url.pathname.match(
      new RegExp("^(/presentation/d/(?:e/)?" + id + ")(?:/|$)"),
    )?.[1];
    if (deck) frame = "https://docs.google.com" + deck + "/embed";
  } else if (
    host === "1drv.ms" ||
    host === "onedrive.live.com" ||
    /^[a-z0-9-]+\.sharepoint\.com$/.test(host)
  ) {
    type = "onedrive";
    if (host === "onedrive.live.com" && url.pathname === "/embed")
      frame = url.href;
  }
  return { type, url: url.href, frame };
}

export function storedLibraryFile(path, id) {
  if (
    typeof path !== "string" ||
    path.includes("..") ||
    !/^[a-zA-Z0-9_./-]+$/.test(path)
  )
    return null;
  if (path.startsWith("library/" + id + "/")) return libraryBucket;
  if (/^(lessons|materials)\//.test(path)) return "cluster6-private";
  return null;
}

export function libraryPreview(row) {
  if (row.source_type !== "upload") {
    const url = libraryLink(row.source_url)?.frame;
    return url ? { mode: "frame", url } : null;
  }
  const path =
    row.preview_path ||
    (row.mime_type === "application/pdf" ||
    /\.pdf$/i.test(row.storage_path || "")
      ? row.storage_path
      : null);
  return path ? { mode: "pdf", path } : null;
}

export function libraryRecordHref(kind, id) {
  return "/library?kind=" + kind + "#" + kind + "-" + encodeURIComponent(id);
}
