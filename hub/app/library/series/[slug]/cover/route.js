import { viewerDatabase } from "../../../../../lib/content";
import {
  libraryBucket,
  libraryEnabled,
} from "../../../../../lib/library-config.mjs";
import { demoEnabled } from "../../../../../lib/demo.mjs";

const headers = {
  "Cache-Control": "private, no-store",
  "Referrer-Policy": "no-referrer",
};
const missing = () => new Response(null, { status: 404, headers });

export async function GET(_, { params }) {
  const { slug } = await params;
  if (
    !libraryEnabled() ||
    demoEnabled() ||
    !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug) ||
    slug.length > 120
  )
    return missing();
  const db = viewerDatabase();
  const { data } = await db
    .from("series")
    .select("id,cover_path")
    .eq("is_published", true)
    .eq("slug", slug)
    .maybeSingle();
  if (!data?.cover_path?.startsWith("series/" + data.id + "/"))
    return missing();
  const { data: asset } = await db.storage
    .from(libraryBucket)
    .createSignedUrl(data.cover_path, 60);
  return asset?.signedUrl
    ? new Response(null, {
        status: 303,
        headers: { ...headers, Location: asset.signedUrl },
      })
    : missing();
}
