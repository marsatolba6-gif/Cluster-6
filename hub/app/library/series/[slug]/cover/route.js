import { viewerDatabase } from "../../../../../lib/content";
import {
  libraryBucket,
  libraryEnabled,
} from "../../../../../lib/library-config.mjs";
import { seriesMembers } from "../../../../../lib/admin-series";
import { firstSeriesPdf } from "../../../../../lib/series-pdf-cover.mjs";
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
    .select("id,pdf_cover_path,pdf_cover_source")
    .eq("is_published", true)
    .eq("slug", slug)
    .maybeSingle();
  if (!data?.pdf_cover_path?.startsWith("series/" + data.id + "/"))
    return missing();
  if (
    firstSeriesPdf(await seriesMembers(data.id))?.path !== data.pdf_cover_source
  )
    return missing();
  const { data: asset } = await db.storage
    .from(libraryBucket)
    .createSignedUrl(data.pdf_cover_path, 60);
  return asset?.signedUrl
    ? new Response(null, {
        status: 303,
        headers: { ...headers, Location: asset.signedUrl },
      })
    : missing();
}
