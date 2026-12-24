import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { viewerDatabase } from "../../../lib/content";
import { demoEnabled } from "../../../lib/demo.mjs";
import { uuid } from "../../../lib/library-config.mjs";
import { manilaDay } from "../../../lib/roster-input.mjs";
import {
  AlbumRename,
  PhotoEdit,
  PhotoRemoval,
  PhotoUpload,
} from "./PhotoForms";
import "./photos-admin.css";

export default async function PhotosAdmin({ segments, query }) {
  if (demoEnabled())
    return (
      <>
        <h1>Photos</h1>
        <p>Photo editing is unavailable in demo mode.</p>
      </>
    );
  const [id, action] = segments;
  const db = await viewerDatabase();
  if (id) {
    const uploading = id === "new" && !action;
    if (
      !uploading &&
      !(uuid.test(id) && action === "edit" && segments.length === 2)
    )
      notFound();
    const { data: events, error } = await db
      .from("events")
      .select("id,title,date")
      .order("date", { ascending: false });
    if (error) throw Error("Could not load gatherings.");
    const today = manilaDay();
    if (uploading)
      return (
        <>
          <h1>Upload photos</h1>
          <PhotoUpload today={today} events={events} />
        </>
      );
    const record = await db
      .from("photos")
      .select("*")
      .eq("id", id)
      .maybeSingle();
    if (record.error) throw Error("Could not load photo.");
    if (!record.data) notFound();
    return (
      <>
        <h1>Edit photo</h1>
        <PhotoEdit today={today} events={events} record={record.data} />
      </>
    );
  }
  const page =
    typeof query.page === "string" && /^\d{1,5}$/.test(query.page)
      ? Math.max(1, Number(query.page))
      : 1;
  const [{ data: photos, count, error }, cleanup] = await Promise.all([
    db
      .from("photos")
      .select("*", { count: "exact" })
      .order("event_title")
      .order("taken_on", { ascending: false })
      .order("sort_order")
      .order("id")
      .range((page - 1) * 25, page * 25 - 1),
    db.from("hub_photo_cleanup").select("id").order("queued_at").limit(10),
  ]);
  if (error || cleanup.error) throw Error("Could not load photos.");
  return (
    <>
      <h1>Photos</h1>
      {query.saved === "1" && <p role="status">Photo saved.</p>}
      <Link className="accent" href="/admin/photos/new">
        Upload photos →
      </Link>
      {photos.length > 0 && (
        <section>
          <h2>Albums</h2>
          {[
            ...new Map(
              photos.map((photo) => [
                photo.event_title.trim().toLowerCase(),
                photo.event_title,
              ]),
            ).values(),
          ].map((name) => (
            <AlbumRename key={name} name={name} />
          ))}
        </section>
      )}
      {!!cleanup.data.length && (
        <section>
          <h2>Files queued for removal</h2>
          <ul>
            {cleanup.data.map(({ id }) => (
              <li key={id}>
                <PhotoRemoval id={id} cleanupOnly />
              </li>
            ))}
          </ul>
        </section>
      )}
      {!photos.length ? (
        <p>No photos in this view.</p>
      ) : (
        <ul className="photo-admin-list">
          {photos.map((photo) => (
            <li key={photo.id}>
              <Image
                src={"/files/photos/" + photo.id + "?view=thumb"}
                alt=""
                width={64}
                height={48}
                loading="lazy"
                unoptimized
              />
              <div>
                <strong>{photo.event_title}</strong>
                <small>
                  {[
                    photo.taken_on,
                    photo.is_cover ? "Cover" : null,
                    "Order " + photo.sort_order,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </small>
                {photo.caption && <p>{photo.caption}</p>}
              </div>
              <div className="photo-admin-actions">
                <Link href={"/admin/photos/" + photo.id + "/edit"}>Edit</Link>
                <PhotoRemoval id={photo.id} version={photo.content_version} />
              </div>
            </li>
          ))}
        </ul>
      )}
      {(page > 1 || count > page * 25) && (
        <nav aria-label="Photo pages" className="photo-admin-actions">
          {page > 1 && (
            <Link href={"/admin/photos?page=" + (page - 1)}>← Previous</Link>
          )}
          <span>Page {page}</span>
          {count > page * 25 && (
            <Link href={"/admin/photos?page=" + (page + 1)}>Next →</Link>
          )}
        </nav>
      )}
    </>
  );
}
