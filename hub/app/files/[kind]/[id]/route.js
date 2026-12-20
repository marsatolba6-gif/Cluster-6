import { demoEnabled } from "../../../../lib/demo.mjs";
import { libraryEnabled } from "../../../../lib/library-config.mjs";
import { libraryFileUrl } from "../../../../lib/admin-library";
import { viewerDatabase } from "../../../../lib/content";
export const dynamic = "force-dynamic";

// Use row IDs, never an arbitrary Storage path provided by a browser.
export async function GET(request, { params }) {
  if (demoEnabled()) return new Response(null, { status: 404 });
  const db = await viewerDatabase();
  const { kind, id } = await params;
  const missing = () =>
    new Response(null, {
      status: 404,
      headers: { "Cache-Control": "private, no-store" },
    });
  if (
    !["photos", "lessons", "materials"].includes(kind) ||
    !/^([a-f0-9]{8}-)([a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(id)
  )
    return missing();
  if (libraryEnabled() && kind !== "photos") {
    const { data, error } = await db
      .from("library_items")
      .select("id,source_type,storage_path,file_name")
      .eq("id", id)
      .eq("kind", kind === "lessons" ? "lesson" : "material")
      .eq("is_published", true)
      .is("deleted_at", null)
      .maybeSingle();
    if (error || !data || data.source_type !== "upload") return missing();
    const file = await libraryFileUrl(data, "download");
    return file?.mode === "download"
      ? new Response(null, {
          status: 303,
          headers: {
            Location: file.url,
            "Cache-Control": "private, no-store",
            "Referrer-Policy": "no-referrer",
          },
        })
      : missing();
  }
  const { data: row, error } = await db
    .from(kind)
    .select("storage_path")
    .eq("id", id)
    .maybeSingle();
  const path = row?.storage_path;
  if (error || !path || !path.startsWith(kind + "/") || path.includes(".."))
    return missing();
  const { data: signed, error: failure } = await db.storage
    .from("cluster6-private")
    .createSignedUrl(path, 60);
  if (failure || !signed?.signedUrl) return missing();
  // Consume the signed URL on the server to preserve the viewer gate and sandbox headers.
  const response = await fetch(signed.signedUrl, {
    cache: "no-store",
    redirect: "error",
  });
  if (!response.ok) return missing();
  const file = await response.blob();
  const name = path
    .split("/")
    .pop()
    .replace(/[^a-zA-Z0-9_.-]/g, "_");
  const type = file.type.split(";")[0];
  const image = [
    "image/jpeg",
    "image/webp",
    "image/png",
    "image/gif",
    "image/avif",
  ].includes(type);
  if (kind === "photos" && !image) return missing();
  const inline =
    image ||
    (kind === "lessons" && ["text/plain", "application/pdf"].includes(type));
  return new Response(file, {
    headers: {
      "Cache-Control": "private, no-store",
      "Content-Type":
        type === "text/plain"
          ? "text/plain; charset=utf-8"
          : type || "application/octet-stream",
      "Content-Disposition":
        (inline ? "inline" : "attachment") + '; filename="' + name + '"',
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; sandbox",
      "Cross-Origin-Resource-Policy": "same-origin",
      "X-Robots-Tag": "noindex, nofollow",
    },
  });
}
