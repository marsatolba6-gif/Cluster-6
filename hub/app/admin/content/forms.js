"use client";

import {
  gatheringStatuses,
  gatheringKinds,
  needsGatheringReason,
} from "../../../lib/gatherings.mjs";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  contentFields,
  manilaDateTime,
  materialTypes,
  maxUpload,
} from "../../../lib/content-fields.mjs";

async function save(form) {
  const response = await fetch("/admin/api/content", {
    method: "POST",
    headers: { "X-Hub-Action": "1" },
    body: form,
  });
  if (response.status === 413)
    throw Error("Choose a file no larger than 3 MB.");
  const result = await response.json().catch(() => null);
  if (!response.ok || !result)
    throw Error(result?.message || "Request failed. Reload before retrying.");
  return result;
}

function pointTo(form, kind, intent, id, version) {
  form.set("kind", kind);
  form.set("intent", intent);
  form.set("id", id);
  if (version) form.set("version", version);
}

export function DeleteContent({ kind, row, title }) {
  const [confirm, setConfirm] = useState(false);
  const [undo, setUndo] = useState(null);
  const [error, setError] = useState("");
  const [restored, setRestored] = useState(false);
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  async function act(intent) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      const form = new FormData();
      pointTo(
        form,
        kind,
        intent,
        intent === "restore" ? undo : row.id,
        row.content_version,
      );
      const response = await save(form);
      setUndo(response.undo ?? null);
      setRestored(intent === "restore");
      setConfirm(false);
    } catch (error) {
      setError(error.message);
    } finally {
      setBusy(false);
      lock.current = false;
    }
  }

  return (
    <div className="content-delete">
      {undo ? (
        <>
          <p role="status">Deleted.</p>
          <button disabled={busy} onClick={() => act("restore")}>
            Undo
          </button>
        </>
      ) : restored ? (
        <p role="status">
          Restored. <a href={"/admin/" + kind}>Reload list</a>
        </p>
      ) : confirm ? (
        <div className="content-confirm">
          <p>Delete {title}?</p>
          <button disabled={busy} onClick={() => setConfirm(false)}>
            Cancel
          </button>
          <button disabled={busy} onClick={() => act("delete")}>
            Confirm delete
          </button>
        </div>
      ) : (
        <button onClick={() => setConfirm(true)} aria-label={"Delete " + title}>
          Delete
        </button>
      )}
      {error && <p role="alert">{error}</p>}
    </div>
  );
}

function Field({ field, record, today }) {
  const [name, label, type, required, maxLength] = field;
  const value =
    record?.[name] ?? (name === "date" || name === "lesson_date" ? today : "");
  if (type === "checkbox")
    return (
      <label className="content-check">
        <input name={name} type="checkbox" defaultChecked={Boolean(value)} />
        {label}
      </label>
    );
  if (type === "textarea")
    return (
      <label>
        {label}
        <textarea
          name={name}
          rows={4}
          required={required}
          maxLength={maxLength}
          defaultValue={value}
        />
      </label>
    );
  return (
    <label>
      {label}
      <input
        name={name}
        type={type}
        required={required}
        maxLength={maxLength}
        defaultValue={
          type === "datetime-local"
            ? manilaDateTime(value)
            : type === "time"
              ? value.slice(0, 5)
              : value
        }
      />
    </label>
  );
}

async function resizePhoto(file) {
  if (file.size > 24 * 1024 * 1024)
    throw Error("Choose an image smaller than 24 MB before compression.");
  let bitmap;
  let temporary;
  try {
    if (typeof createImageBitmap === "function") {
      try {
        bitmap = await createImageBitmap(file);
      } catch {}
    }
    if (!bitmap) {
      temporary = URL.createObjectURL(file);
      bitmap = new Image();
      bitmap.src = temporary;
      await bitmap.decode();
    }
    const width = bitmap.naturalWidth || bitmap.width;
    const height = bitmap.naturalHeight || bitmap.height;
    const scale = Math.min(1, 1600 / Math.max(width, height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    const context = canvas.getContext("2d", { alpha: false });
    context.fillStyle = "#fff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", 0.82),
    );
    if (!blob || blob.size > maxUpload)
      throw Error("This photo could not be compressed to 3 MB.");
    return new File([blob], file.name.replace(/\.[^.]*$/, "") + ".jpg", {
      type: "image/jpeg",
    });
  } finally {
    bitmap?.close?.();
    if (temporary) URL.revokeObjectURL(temporary);
  }
}

function GatheringFields({ record, attendanceEnabled }) {
  const [status, setStatus] = useState(record?.gathering_status ?? "scheduled");
  const needsReason = needsGatheringReason({ gathering_status: status });
  return (
    <>
      <label>
        Gathering type
        <select
          name="gathering_kind"
          defaultValue={record?.gathering_kind ?? "event"}
        >
          {Object.entries(gatheringKinds).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </label>
      <label>
        Attendance status
        <select
          name="gathering_status"
          value={status}
          onChange={(event) => setStatus(event.target.value)}
        >
          {Object.entries(gatheringStatuses)
            .filter(([value]) => attendanceEnabled || value !== "not_held")
            .map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
        </select>
      </label>
      {status === "held" ? (
        <label>
          People who attended (optional)
          <input
            name="attendance"
            type="number"
            min="0"
            max="100000"
            step="1"
            defaultValue={record?.attendance ?? ""}
          />
        </label>
      ) : (
        <input type="hidden" name="attendance" value="" />
      )}
      {needsReason || status === "not_held" ? (
        <label>
          Reason shown in the archive{!needsReason && " (optional)"}
          <textarea
            name="status_reason"
            rows={3}
            required={needsReason}
            maxLength={500}
            defaultValue={record?.status_reason ?? ""}
          />
        </label>
      ) : (
        <input type="hidden" name="status_reason" value="" />
      )}
    </>
  );
}

export function ContentForm({ kind, record, today, attendanceEnabled }) {
  const router = useRouter();
  const lock = useRef(false);
  const recordId = useRef(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [source, setSource] = useState(record?.storage_path ? "file" : "link");
  const [queue, setQueue] = useState([]);
  const [progress, setProgress] = useState("");
  const [hasSaved, setHasSaved] = useState(false);
  const newPhotos = kind === "photos" && !record;
  const list = "/admin/" + kind;

  function loadFiles(event) {
    const files = Array.from(event.target.files ?? []);
    if (files.length > 20) {
      event.target.value = "";
      setQueue([]);
      setError("Choose up to 20 photos per batch.");
      return;
    }
    setError("");
    setQueue(
      files.map((file) => ({ file, id: crypto.randomUUID(), state: "ready" })),
    );
  }

  async function uploadPhotos(form) {
    const pending = queue.filter((item) => item.state !== "saved");
    if (!pending.length) throw Error("Choose at least one photo.");
    for (const [index, item] of pending.entries()) {
      setProgress(`Uploading ${index + 1} of ${pending.length}`);
      let message = "";
      try {
        pointTo(form, kind, "create", item.id);
        form.set("file", await resizePhoto(item.file));
        await save(form);
      } catch (error) {
        message = error.message;
      }
      setQueue((previous) =>
        previous.map((entry) =>
          entry.id === item.id
            ? { ...entry, state: message ? "failed" : "saved", message }
            : entry,
        ),
      );
    }
    setHasSaved(true);
    setProgress("Upload batch finished. Review each file’s status below.");
  }

  async function submit(event) {
    event.preventDefault();
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError("");
    const form = new FormData(event.currentTarget);
    form.delete("selected");
    try {
      if (newPhotos) {
        await uploadPhotos(form);
        return;
      }
      recordId.current ??= record?.id ?? crypto.randomUUID();
      pointTo(
        form,
        kind,
        record ? "edit" : "create",
        recordId.current,
        record?.content_version,
      );
      const file = form.get("file");
      if (file instanceof File && file.size) {
        if (kind === "photos") form.set("file", await resizePhoto(file));
        else if (file.size > maxUpload)
          throw Error("Choose a file no larger than 3 MB.");
      }
      await save(form);
      router.push(list + "?saved=1");
      router.refresh();
    } catch (error) {
      setError(error.message);
    } finally {
      setBusy(false);
      lock.current = false;
    }
  }

  const pending = queue.some((item) => item.state !== "saved");
  return (
    <form className="content-form" onSubmit={submit}>
      <fieldset disabled={busy}>
        {contentFields[kind].map((field) => (
          <Field key={field[0]} field={field} record={record} today={today} />
        ))}
        {kind === "events" && (
          <GatheringFields
            record={record}
            attendanceEnabled={attendanceEnabled}
          />
        )}
        {kind === "announcements" && (
          <p>
            Turn on Publish to show this on the site. If a publish time is set,
            it appears at that time in Manila.
          </p>
        )}
        {kind === "lessons" && record?.storage_path && (
          <p>Leave the link blank to keep the attached lesson file.</p>
        )}
        {kind === "materials" && (
          <>
            <label>
              Source
              <select
                name="source"
                value={source}
                onChange={(event) => setSource(event.target.value)}
              >
                <option value="link">Link</option>
                <option value="file">Upload a file</option>
              </select>
            </label>
            {source === "link" ? (
              <>
                <label>
                  HTTPS link
                  <input
                    type="url"
                    name="url"
                    required
                    maxLength={2048}
                    defaultValue={record?.url ?? ""}
                  />
                </label>
                <label>
                  Type
                  <select
                    name="type"
                    defaultValue={
                      record?.storage_path ? "Link" : (record?.type ?? "Link")
                    }
                  >
                    {materialTypes.map((type) => (
                      <option key={type}>{type}</option>
                    ))}
                  </select>
                </label>
              </>
            ) : (
              <>
                <label>
                  {record?.storage_path ? "Replace file (optional)" : "File"}
                  <input
                    type="file"
                    name="file"
                    required={!record?.storage_path}
                    accept=".pdf,.doc,.docx,.jpg,.jpeg,.png,.webp"
                  />
                </label>
                <p>PDF, DOC, DOCX, JPEG, PNG or WebP · 3 MB maximum.</p>
              </>
            )}
          </>
        )}
        {kind === "photos" && (
          <>
            <label>
              {newPhotos ? "Photos" : "Replace photo (optional)"}
              <input
                name={newPhotos ? "selected" : "file"}
                type="file"
                accept="image/*"
                multiple={newPhotos}
                onChange={newPhotos ? loadFiles : undefined}
              />
            </label>
            <p>
              {newPhotos
                ? "Choose up to 20 photos. The event title and caption apply to the batch. "
                : ""}
              Photos are resized and compressed before upload.
            </p>
          </>
        )}
      </fieldset>
      {error && <p role="alert">{error}</p>}
      {progress && <p role="status">{progress}</p>}
      {queue.length > 0 && (
        <ul className="content-queue">
          {queue.map(({ id, file, state, message }) => (
            <li key={id}>
              <strong>{file.name}</strong>
              <span>
                {state === "saved"
                  ? "Saved"
                  : state === "failed"
                    ? "Failed"
                    : "Ready"}
                {message && " · " + message}
              </span>
            </li>
          ))}
        </ul>
      )}
      <div className="admin-actions">
        <a href={list}>{hasSaved ? "Back to photos" : "Cancel"}</a>
        <button className="send" disabled={busy || (newPhotos && !pending)}>
          {busy
            ? "Saving…"
            : newPhotos
              ? hasSaved
                ? "Retry unsaved photos"
                : "Upload photos"
              : "Save →"}
        </button>
      </div>
    </form>
  );
}
