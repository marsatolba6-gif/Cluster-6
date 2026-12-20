"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { maxLibraryUpload } from "../../../lib/library-config.mjs";

async function request(data) {
  const response = await fetch("/admin/api/library", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Hub-Action": "1" },
    body: JSON.stringify(data),
  });
  const result = await response.json().catch(() => null);
  if (!response.ok || !result)
    throw Error(result?.message || "Could not finish the request.");
  return result;
}

async function upload(id, slot, file) {
  if (!file?.size) return null;
  if (file.size > maxLibraryUpload) throw Error("Choose a file up to 25 MB.");
  const { ticket, url, mime } = await request({
    action: "sign",
    id,
    slot,
    name: file.name,
    bytes: file.size,
  });
  // The file bytes go directly from the browser to the signed Storage URL.
  const response = await fetch(url, {
    method: "PUT",
    headers: { "Content-Type": mime, "x-upsert": "false" },
    body: file,
    credentials: "omit",
    referrerPolicy: "no-referrer",
  });
  if (!response.ok)
    throw Error("The file upload failed. Check your connection and retry.");
  return ticket;
}

export function LibraryForm({ item, categories, initialKind, today }) {
  const router = useRouter();
  const [kind, setKind] = useState(item?.kind || initialKind);
  const [source, setSource] = useState(
    item?.source_type === "upload"
      ? "upload"
      : !item || item.source_type === "link"
        ? "other"
        : "provider",
  );
  const [category, setCategory] = useState(
    item?.category || categories[0] || "",
  );
  const newCategory = !category;
  const [busy, setBusy] = useState("");
  const [failure, setFailure] = useState("");
  const operation = useRef(null);
  const recordId = useRef(item?.id ?? null);

  async function save(event) {
    event.preventDefault();
    if (operation.current) return;
    const fields = new FormData(event.currentTarget);
    const id = (recordId.current ??= crypto.randomUUID());
    operation.current = id;
    setFailure("");
    setBusy(
      source === "upload" &&
        (fields.get("file")?.size || fields.get("preview")?.size)
        ? "Uploading directly to storage…"
        : "Saving…",
    );
    try {
      const fileTicket =
        source === "upload"
          ? await upload(id, "file", fields.get("file"))
          : null;
      const previewTicket =
        source === "upload"
          ? await upload(id, "preview", fields.get("preview"))
          : null;
      setBusy("Saving…");
      await request({
        id,
        version: item?.content_version ?? null,
        action: "save",
        kind,
        source,
        title: fields.get("title"),
        description: fields.get("description"),
        category: fields.get(newCategory ? "newCategory" : "category"),
        itemDate: fields.get("itemDate"),
        speaker: fields.get("speaker"),
        url: fields.get("url"),
        fileTicket,
        previewTicket,
        removePreview: fields.has("removePreview"),
        published: fields.has("published"),
        pinned: fields.has("pinned"),
      });
      router.push("/admin/library?kind=" + kind + "&saved=1");
      router.refresh();
    } catch (error) {
      setFailure(error.message);
    } finally {
      operation.current = null;
      setBusy("");
    }
  }

  return (
    <form className="content-form library-admin-form" onSubmit={save}>
      <fieldset disabled={Boolean(busy)}>
        <legend className="sr-only">Library item details</legend>
        <fieldset className="library-segments">
          <legend className="label">Kind</legend>
          {["lesson", "material"].map((option) => (
            <label key={option}>
              <input
                type="radio"
                name="kind"
                value={option}
                checked={kind === option}
                onChange={() => setKind(option)}
              />
              {option === "lesson" ? "Lesson" : "Material"}
            </label>
          ))}
        </fieldset>
        <label>
          Title
          <input
            name="title"
            required
            maxLength={180}
            defaultValue={item?.title}
          />
        </label>
        <div className="library-admin-pair">
          <label>
            Category
            <select
              name="category"
              value={category}
              onChange={(event) => setCategory(event.target.value)}
            >
              {categories.map((category) => (
                <option key={category}>{category}</option>
              ))}
              <option value="">New category</option>
            </select>
          </label>
          {newCategory && (
            <label>
              New category
              <input name="newCategory" required maxLength={60} />
            </label>
          )}
          <label>
            {kind === "lesson" ? "Lesson date" : "Date added"}
            <input
              type="date"
              name="itemDate"
              required
              defaultValue={item?.item_date || today}
            />
          </label>
        </div>
        {kind === "lesson" && (
          <label>
            Speaker (optional)
            <input
              name="speaker"
              maxLength={120}
              defaultValue={item?.speaker || ""}
            />
          </label>
        )}
        <label>
          Description (optional, up to 140 characters)
          <input
            name="description"
            maxLength={140}
            defaultValue={item?.description}
          />
        </label>
        <label>
          Source
          <select
            value={source}
            onChange={(event) => setSource(event.target.value)}
          >
            <option value="upload">Upload</option>
            <option value="provider">Drive / Slides / OneDrive link</option>
            <option value="other">Other link</option>
          </select>
        </label>
        {source === "upload" ? (
          <>
            <label>
              {item?.storage_path ? "Replace file (optional)" : "File"}
              <input
                name="file"
                type="file"
                accept=".pdf,.jpg,.jpeg,.png,.webp,.doc,.docx"
                required={!item?.storage_path}
              />
            </label>
            <p className="meta">
              PDF, Word or image files up to 25 MB. Uploads are downloaded as
              attachments.
            </p>
            <label>
              Optional preview PDF
              <input type="file" name="preview" accept=".pdf,application/pdf" />
            </label>
            {item?.preview_path && (
              <label className="content-check">
                <input type="checkbox" name="removePreview" /> Remove current
                preview PDF
              </label>
            )}
          </>
        ) : (
          <label>
            HTTPS link
            <input
              name="url"
              type="url"
              required
              maxLength={2048}
              defaultValue={item?.source_url || ""}
            />
          </label>
        )}
        <div className="library-admin-pair">
          <label className="content-check">
            <input
              type="checkbox"
              name="published"
              defaultChecked={item?.is_published ?? true}
            />{" "}
            Published
          </label>
          <label className="content-check">
            <input
              type="checkbox"
              name="pinned"
              defaultChecked={item?.is_pinned ?? false}
            />{" "}
            Pin to top
          </label>
        </div>
      </fieldset>
      <div className="library-admin-save">
        {busy && <p role="status">{busy}</p>}
        {failure && <p role="alert">{failure}</p>}
        <button type="submit" disabled={Boolean(busy)}>
          Save item
        </button>
        <Link href="/admin/library">Cancel</Link>
      </div>
    </form>
  );
}

function PdfPreview({ url }) {
  const canvas = useRef(null);
  const [document, setDocument] = useState(null);
  const [page, setPage] = useState(1);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    let load;
    import("pdfjs-dist")
      .then((pdf) => {
        if (!active) return null;
        pdf.GlobalWorkerOptions.workerSrc = new URL(
          "pdfjs-dist/build/pdf.worker.min.mjs",
          import.meta.url,
        ).href;
        load = pdf.getDocument({
          url,
          isEvalSupported: false,
          enableXfa: false,
          useWasm: false,
        });
        return load.promise;
      })
      .then((pdf) => {
        if (active && pdf) setDocument(pdf);
      })
      .catch(() => {
        if (active)
          setError(
            "The PDF could not be opened. Reopen Preview or download the file.",
          );
      });
    return () => {
      active = false;
      load?.destroy().catch(() => {});
    };
  }, [url]);
  useEffect(() => {
    if (!document) return;
    let active = true;
    let draw;
    document
      .getPage(page)
      .then((sheet) => {
        if (!active || !canvas.current) return null;
        const base = sheet.getViewport({ scale: 1 });
        const viewport = sheet.getViewport({
          scale: Math.min(2, 1400 / Math.max(base.width, base.height)),
        });
        const target = canvas.current;
        target.width = viewport.width;
        target.height = viewport.height;
        draw = sheet.render({ canvas: target, viewport });
        return draw.promise;
      })
      .catch(() => {
        if (active) setError("This page could not render.");
      });
    return () => {
      active = false;
      draw?.cancel();
    };
  }, [document, page]);
  return (
    <>
      {error && <p role="alert">{error}</p>}
      {!document && !error && <p role="status">Opening PDF…</p>}
      {document && (
        <div className="library-row-actions">
          <button disabled={page === 1} onClick={() => setPage(page - 1)}>
            Previous page
          </button>
          <span aria-live="polite">
            Page {page} of {document.numPages}
          </span>
          <button
            disabled={page === document.numPages}
            onClick={() => setPage(page + 1)}
          >
            Next page
          </button>
        </div>
      )}
      <canvas
        ref={canvas}
        aria-label={"PDF page " + page}
        role="img"
        hidden={!document}
      />
    </>
  );
}

export function LibraryActions({ item, preview }) {
  const router = useRouter();
  const dialog = useRef(null);
  const [file, setFile] = useState(null);
  const [confirm, setConfirm] = useState(false);
  const [removed, setRemoved] = useState(false);
  const [version, setVersion] = useState(item.content_version);
  const [published, setPublished] = useState(item.is_published);
  const [pinned, setPinned] = useState(item.is_pinned);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const lock = useRef(false);

  async function run(action) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError("");
    setNote("");
    try {
      const result = await request({ id: item.id, version, action });
      if (action === "preview") {
        setFile(result);
        dialog.current.showModal();
      } else if (action === "download") {
        window.location.assign(result.url);
      } else {
        setVersion(result.version);
        setPublished(result.published);
        setPinned(result.pinned);
        setRemoved(action === "delete");
        setConfirm(false);
        setNote(
          action === "delete"
            ? "Item deleted."
            : action === "restore"
              ? "Item restored."
              : "Changes saved.",
        );
        // The delete receipt stays in place while Undo is available.
        if (action !== "delete") router.refresh();
      }
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
      lock.current = false;
    }
  }

  return (
    <>
      <div className="library-row-actions">
        {removed ? (
          <button disabled={busy} onClick={() => run("restore")}>
            Undo
          </button>
        ) : (
          <>
            <Link href={"/admin/library/" + item.id + "/edit"}>Edit</Link>
            {preview && (
              <button disabled={busy} onClick={() => run("preview")}>
                Preview
              </button>
            )}
            <button disabled={busy} onClick={() => run("download")}>
              {item.source_type === "upload" ? "Download" : "Open link"}
            </button>
            <button disabled={busy} onClick={() => run("pin")}>
              {pinned ? "Unpin" : "Pin"}
            </button>
            <button disabled={busy} onClick={() => run("publish")}>
              {published ? "Unpublish" : "Publish"}
            </button>
            <button disabled={busy} onClick={() => setConfirm(true)}>
              Delete
            </button>
          </>
        )}
      </div>
      {confirm && (
        <div className="library-row-actions">
          <p>Delete {item.title}?</p>
          <button disabled={busy} onClick={() => run("delete")}>
            Confirm delete
          </button>
          <button onClick={() => setConfirm(false)}>Cancel</button>
        </div>
      )}
      {note && <p role="status">{note}</p>}
      {error && <p role="alert">{error}</p>}
      <dialog
        ref={dialog}
        className="library-preview"
        aria-label={"Preview " + item.title}
        onClose={() => setFile(null)}
      >
        <div className="library-row-actions">
          <strong>{item.title}</strong>
          <button onClick={() => dialog.current.close()}>Close preview</button>
        </div>
        {file?.mode === "pdf" && <PdfPreview url={file.url} />}
        {file?.mode === "frame" && (
          <iframe
            src={file.url}
            title={item.title}
            sandbox="allow-scripts allow-same-origin allow-presentation"
            referrerPolicy="no-referrer"
            allowFullScreen
          />
        )}
      </dialog>
    </>
  );
}
