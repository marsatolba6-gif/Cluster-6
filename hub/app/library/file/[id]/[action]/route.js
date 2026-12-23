import { libraryFileUrl } from "../../../../../lib/admin-library";
import { viewerDatabase } from "../../../../../lib/content";
import { demoEnabled } from "../../../../../lib/demo.mjs";
import { libraryEnabled, uuid } from "../../../../../lib/library-config.mjs";

const headers = {
  "Cache-Control": "private, no-store",
  "Referrer-Policy": "no-referrer",
  "X-Robots-Tag": "noindex, nofollow",
};

export async function GET(_request, { params }) {
  const { id, action } = await params;
  const missing = () => new Response(null, { status: 404, headers });
  if (
    !libraryEnabled() ||
    demoEnabled() ||
    !uuid.test(id) ||
    !["preview", "download", "thumbnail"].includes(action)
  )
    return missing();

  const db = await viewerDatabase();
  const { data, error } = await db
    .from("library_public_items")
    .select(
      "id,source_type,source_url,storage_path,preview_path,thumb_path,file_name,mime_type",
    )
    .eq("id", id)
    .eq("is_published", true)
    .is("deleted_at", null)
    .maybeSingle();
  if (
    error ||
    !data ||
    (action !== "preview" &&
      (action === "download"
        ? data.source_type !== "upload"
        : !data.thumb_path))
  )
    return missing();

  const asset = await libraryFileUrl(data, action);
  if (!asset) return missing();
  return action === "preview"
    ? Response.json(asset, { headers })
    : new Response(null, {
        status: 303,
        headers: { ...headers, Location: asset.url },
      });
}
