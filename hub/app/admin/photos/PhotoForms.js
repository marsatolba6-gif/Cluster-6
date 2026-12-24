"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useActionState, useRef, useState } from "react";
import { manilaDay } from "../../../lib/roster-input.mjs";
import { originalPhotoDate } from "../../../lib/photo-exif.mjs";
import { photoByteLimit, photoSizes } from "../../../lib/photo-config.mjs";
import { beginPhotoUpload, savePhotoChange, saveAlbumName } from "./actions";

const maxFiles = 20;

function encode(canvas, type) {
  return new Promise((resolve) => canvas.toBlob(resolve, type, 0.82));
}

async function variantsFor(file) {
  const image = await createImageBitmap(file, {
    imageOrientation: "from-image",
  }).catch(() => {
    throw Error("Choose a supported image, such as JPEG, PNG, or WebP.");
  });
  try {
    const result = {};
    const canvas = document.createElement("canvas");
    try {
      for (const [name, size] of Object.entries(photoSizes)) {
        const scale = Math.min(1, size / Math.max(image.width, image.height));
        canvas.width = Math.max(1, Math.round(image.width * scale));
        canvas.height = Math.max(1, Math.round(image.height * scale));
        const context = canvas.getContext("2d", { alpha: false });
        if (!context) throw Error("This browser could not resize the image.");
        context.fillStyle = "white";
        context.fillRect(0, 0, canvas.width, canvas.height);
        context.drawImage(image, 0, 0, canvas.width, canvas.height);
        let blob = await encode(canvas, "image/webp");
        if (blob?.type !== "image/webp")
          blob = await encode(canvas, "image/jpeg");
        if (
          !blob?.size ||
          blob.size > photoByteLimit ||
          !["image/webp", "image/jpeg"].includes(blob.type)
        )
          throw Error("The resized image is too large to upload.");
        result[name] = blob;
      }
      return result;
    } finally {
      canvas.width = canvas.height = 0;
    }
  } finally {
    image.close();
  }
}

function sendFile(url, blob, onProgress) {
  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open("PUT", url);
    request.timeout = 180000;
    request.setRequestHeader("Content-Type", blob.type);
    request.setRequestHeader("x-upsert", "false");
    request.upload.onprogress = (event) => onProgress(event.loaded);
    request.onload = () => {
      if (request.status >= 200 && request.status < 300) resolve();
      else
        reject(Error("Storage could not accept the image. Retry the photo."));
    };
    request.onerror = request.ontimeout = () =>
      reject(Error("The connection cut out. Retry the photo."));
    request.send(blob);
  });
}

function formFields(form) {
  const data = new FormData(form);
  return {
    album: data.get("album"),
    eventId: data.get("event"),
    caption: data.get("caption"),
    date: data.get("taken"),
    order: data.get("order"),
    cover: data.has("cover"),
  };
}

function Fields({ events, today, record }) {
  const [event, setEvent] = useState(record?.event_id || "");
  return (
    <>
      <label>
        Linked event
        <select
          name="event"
          value={event}
          onChange={(e) => setEvent(e.target.value)}
        >
          <option value="">No linked event</option>
          {events.map((item) => (
            <option key={item.id} value={item.id}>
              {item.date} · {item.title}
            </option>
          ))}
        </select>
      </label>
      <label>
        Album name
        <input
          required
          name="album"
          maxLength={180}
          defaultValue={record?.event_title || ""}
        />
      </label>
      <label>
        Caption (optional)
        <input
          name="caption"
          maxLength={300}
          defaultValue={record?.caption || ""}
        />
      </label>
      <div className="photo-admin-fields">
        {record && (
          <label>
            Date taken
            <input
              name="taken"
              type="date"
              required
              defaultValue={record.taken_on || today}
            />
          </label>
        )}
        <label>
          Sort order
          <input
            name="order"
            type="number"
            min="0"
            max="99999"
            step="1"
            required
            defaultValue={record?.sort_order ?? 0}
          />
        </label>
      </div>
      <label className="content-check">
        <input
          name="cover"
          type="checkbox"
          defaultChecked={record?.is_cover || false}
        />{" "}
        Album cover
      </label>
    </>
  );
}

export function PhotoUpload({ events, today }) {
  const [queue, setQueue] = useState([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [dragging, setDragging] = useState(false);
  const lock = useRef(false);
  const retry = useRef(new Map());
  function update(id, patch) {
    setQueue((items) =>
      items.map((item) => (item.id === id ? { ...item, ...patch } : item)),
    );
  }
  function add(files) {
    if (lock.current || !files.length) return;
    setMessage(
      queue.length + files.length > maxFiles
        ? "Choose up to 20 photos per batch."
        : "",
    );
    const available = Math.max(0, maxFiles - queue.length);
    const next = Array.from(files)
      .slice(0, available)
      .map((file) => ({
        id: crypto.randomUUID(),
        file,
        status: "ready",
        progress: 0,
      }));
    setQueue((items) => [...items, ...next]);
  }
  async function save(event) {
    event.preventDefault();
    if (lock.current) return;
    const details = formFields(event.currentTarget);
    const selected = event.nativeEvent.submitter?.value;
    const pending = queue.filter(
      ({ id, status }) => status !== "saved" && (!selected || id === selected),
    );
    if (!pending.length) return;
    lock.current = true;
    setBusy(true);
    setMessage("");
    try {
      for (const [index, item] of pending.entries()) {
        const cached = retry.current.get(item.id) || { sent: new Set() };
        retry.current.set(item.id, cached);
        try {
          const rowDetails = cached.details || {
            ...details,
            date:
              (await originalPhotoDate(item.file).catch(() => null)) ||
              manilaDay(),
            order: Math.min(
              99999,
              Number(details.order) +
                queue.findIndex(({ id }) => id === item.id),
            ),
            cover:
              details.cover &&
              !queue.some(({ status }) => status === "saved") &&
              index === 0,
          };
          if (!cached.details) cached.details = rowDetails;
          if (!cached.files) {
            update(item.id, { status: "resizing", error: "" });
            cached.files = await variantsFor(item.file);
          }
          if (!cached.ticket) {
            const sizes = Object.fromEntries(
              Object.entries(cached.files).map(([name, blob]) => [
                name,
                { mime: blob.type, bytes: blob.size },
              ]),
            );
            const urls = await beginPhotoUpload({ id: item.id, sizes });
            if (urls.error) throw Error(urls.error);
            cached.ticket = urls.ticket;
            cached.signed = urls.signed;
          }
          const variants = Object.entries(cached.files);
          const total = variants.reduce((sum, [, blob]) => sum + blob.size, 0);
          let sent = variants.reduce(
            (sum, [name, blob]) =>
              sum + (cached.sent.has(name) ? blob.size : 0),
            0,
          );
          update(item.id, { status: "uploading", error: "" });
          for (const [name, blob] of variants) {
            if (cached.sent.has(name)) continue;
            await sendFile(cached.signed[name], blob, (loaded) =>
              update(item.id, {
                progress: Math.min(
                  100,
                  Math.round((100 * (sent + loaded)) / total),
                ),
              }),
            );
            cached.sent.add(name);
            sent += blob.size;
          }
          update(item.id, { status: "saving", progress: 100 });
          const result = await savePhotoChange({
            action: "create",
            id: item.id,
            ticket: cached.ticket,
            ...rowDetails,
          });
          if (result.error) throw Error(result.error);
          retry.current.delete(item.id);
          update(item.id, { status: "saved", progress: 100 });
        } catch (error) {
          // Request a fresh set of upload slots on a transport error. A save
          // retry reuses its completed ticket, so it won't duplicate records.
          if (
            cached.signed &&
            cached.sent.size !== Object.keys(photoSizes).length
          ) {
            cached.ticket = null;
            cached.signed = null;
            cached.sent.clear();
          }
          update(item.id, {
            status: "failed",
            error: error.message || "Could not upload this photo.",
          });
        }
      }
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  const waiting = queue.some((item) => item.status !== "saved");
  return (
    <form className="content-form" onSubmit={save}>
      <fieldset disabled={busy}>
        <Fields events={events} today={today} />
        <p className="meta">
          Album and caption apply to this batch. Set individual captions and
          covers after upload. The date comes from each photo, or today if the
          file has no original date.
        </p>
        <div
          className={"photos-drop" + (dragging ? " dragging" : "")}
          onDragOver={(e) => {
            e.preventDefault();
            if (!busy) setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            add(e.dataTransfer.files);
          }}
        >
          <label>
            Drop photos here or choose files
            <input
              type="file"
              accept="image/*"
              multiple
              onChange={(e) => {
                add(e.target.files);
                e.target.value = "";
              }}
            />
          </label>
          <p>Ask people before posting photos where they’re recognizable.</p>
        </div>
      </fieldset>
      {message && <p role="alert">{message}</p>}
      {!!queue.length && (
        <ul className="content-queue">
          {queue.map((item) => (
            <li key={item.id}>
              <strong>{item.file.name}</strong>
              <span role={item.status === "failed" ? "alert" : "status"}>
                {item.error || item.status}
              </span>
              {["uploading", "saving"].includes(item.status) && (
                <progress
                  max={100}
                  value={item.progress}
                  aria-label={"Upload progress for " + item.file.name}
                />
              )}
              {!busy && item.status !== "saved" && (
                <button
                  type="button"
                  onClick={() => {
                    retry.current.delete(item.id);
                    setQueue((q) => q.filter((photo) => photo.id !== item.id));
                  }}
                >
                  Remove {item.file.name}
                </button>
              )}
              {!busy && item.status === "failed" && (
                <button type="submit" value={item.id}>
                  Retry {item.file.name}
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      <div className="photo-admin-actions">
        <Link href="/admin/photos">Done</Link>
        <button type="submit" disabled={busy || !waiting}>
          {busy ? "Uploading…" : "Upload photos"}
        </button>
      </div>
    </form>
  );
}

export function PhotoEdit({ events, today, record }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function save(event) {
    event.preventDefault();
    if (busy) return;
    const fields = formFields(event.currentTarget);
    setBusy(true);
    setError("");
    try {
      const result = await savePhotoChange({
        action: "edit",
        id: record.id,
        version: record.content_version,
        ...fields,
      });
      if (result.error) throw Error(result.error);
      router.push("/admin/photos?saved=1");
      router.refresh();
    } catch (error) {
      setError(error.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className="content-form" onSubmit={save}>
      <fieldset disabled={busy}>
        <Fields events={events} today={today} record={record} />
      </fieldset>
      {error && <p role="alert">{error}</p>}
      <div className="photo-admin-actions">
        <Link href="/admin/photos">Cancel</Link>
        <button disabled={busy}>Save photo</button>
      </div>
    </form>
  );
}

export function PhotoRemoval({ id, version, cleanupOnly = false }) {
  const router = useRouter();
  const [confirm, setConfirm] = useState(false);
  const [pending, setPending] = useState(cleanupOnly);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function remove() {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const result = await savePhotoChange({
        action: pending ? "cleanup" : "delete",
        id,
        version,
      });
      if (result.error) throw Error(result.error);
      setConfirm(false);
      setPending(!result.cleanup);
      if (!result.cleanup)
        setError(
          "The photo is hidden. Its files are still queued for removal.",
        );
      router.refresh();
    } catch (error) {
      setError(error.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="photo-admin-actions">
      {pending ? (
        <button disabled={busy} onClick={remove}>
          Retry file removal
        </button>
      ) : confirm ? (
        <>
          <button disabled={busy} onClick={remove}>
            Delete photo and files
          </button>
          <button disabled={busy} onClick={() => setConfirm(false)}>
            Cancel
          </button>
        </>
      ) : (
        <button onClick={() => setConfirm(true)}>Delete</button>
      )}
      {confirm && <p>This removes the photo and every stored size.</p>}
      {error && <p role="alert">{error}</p>}
    </div>
  );
}

export function AlbumRename({ name }) {
  const [state, action, pending] = useActionState(saveAlbumName, {});
  const router = useRouter();
  return (
    <details>
      <summary>Rename {name}</summary>
      {state.count != null ? (
        <p role="status">
          Album renamed to {state.title}.{" "}
          <button type="button" onClick={() => router.refresh()}>
            Refresh list
          </button>
        </p>
      ) : (
        <form action={action} className="content-form">
          <input type="hidden" name="from" value={name} />
          <label>
            Album name
            <input name="title" required maxLength={180} defaultValue={name} />
          </label>
          <button type="submit" disabled={pending}>
            {pending ? "Renaming…" : "Rename album"}
          </button>
          {state.error && <p role="alert">{state.error}</p>}
        </form>
      )}
    </details>
  );
}
